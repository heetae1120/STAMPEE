import {pending,recordConsent} from '../compliance/policies.mjs';
import {createHmac,randomBytes,createCipheriv,createDecipheriv} from 'node:crypto';
import {Secret,TOTP} from 'otpauth';
import {loadAdminAccess} from '../admin-permissions.mjs';
import {requireThat} from '../validation.mjs';

export const random=()=>randomBytes(32).toString('hex');
export const forbidden=(ok)=>requireThat(ok,'접근 권한을 확인해 주세요.',403,'FORBIDDEN');
export const needed=ok=>requireThat(ok,'다시 로그인해 주세요.',401,'AUTH_REQUIRED');
export const recent=s=>requireThat(s.recent,'계정 설정에서 인증 앱 코드를 다시 확인해 주세요.',403,'MFA_REQUIRED');
export const oneRow=async(tx,sql,params)=>(await tx.query(sql,params)).rows[0];
export const consent=recordConsent;
// A trial identity is accepted only in the private trial. A public Kakao
// release must not revive a session backed by an owner trial identifier.
export const sessionProvider=`CASE WHEN i.provider='kakao' AND i.subject LIKE 'trial:%'
  THEN 'kakao_trial' ELSE i.provider END`;
export function security(c,e){
  const secret=e.SESSION_SECRET,key=e.ENCRYPTION_KEY;
  if(![secret,key].every(v=>/^[a-f0-9]{64}$/i.test(v))||secret.toLowerCase()===key.toLowerCase())throw Error('Require independent 32-byte keys');
  const digest=value=>createHmac('sha256',Buffer.from(secret,'hex')).update(value).digest('hex');
  const name=k=>(c.hosted?'__Host-':'')+'stampy_'+(c.journey?.namespace??'')+k;
  const read=(req,k)=>req.headers.cookie?.split(/;\s*/).find(v=>v.startsWith(name(k)+'='))?.slice(name(k).length+1)??'';
  const set=(res,k,value='',age=0)=>res.appendHeader('Set-Cookie',name(k)+'='+value+'; Path=/; HttpOnly; SameSite=Lax; Max-Age='+age+(c.hosted?'; Secure':''));
  function encrypt(id,plain){
    const iv=randomBytes(12);
    const cipher=createCipheriv('aes-256-gcm',Buffer.from(key,'hex'),iv);
    cipher.setAAD(Buffer.from(id));
    return Buffer.concat([iv,cipher.update(plain),cipher.final(),cipher.getAuthTag()]).toString('base64');
  }
  function decrypt(id,encoded,binary=false){
    const data=Buffer.from(encoded,'base64');
    const cipher=createDecipheriv('aes-256-gcm',Buffer.from(key,'hex'),data.subarray(0,12));
    cipher.setAAD(Buffer.from(id));
    cipher.setAuthTag(data.subarray(-16));
    const plain=Buffer.concat([cipher.update(data.subarray(12,-16)),cipher.final()]);
    return binary?plain:plain.toString();
  }
  async function factor(tx,s,code){
    forbidden(s.role==='admin');
    if(code===undefined){
      forbidden(!s.enrolled_at);
      const seed=new Secret({size:20}).base32;
      await tx.query('UPDATE members SET factor=$2 WHERE account_id=$1',[s.account_id,encrypt(s.account_id,seed)]);
      return {seed};
    }
    const timestamp=Date.now();
    const delta=s.factor&&typeof code==='string'&&/^\d{6}$/.test(code)?
      new TOTP({secret:decrypt(s.account_id,s.factor)}).validate({token:code,window:1,timestamp}):null;
    const step=Math.floor(timestamp/30000)+delta;
    requireThat(delta!==null&&step>Number(s.last_step),'새 인증 코드를 확인해 주세요.',403,'MFA_INVALID');
    await tx.query('UPDATE members SET enrolled_at=coalesce(enrolled_at,now()),last_step=$2 WHERE account_id=$1',[s.account_id,step]);
  }
  async function limit(db,req,action,subject){
    const strict=['resend','forgot','signup'].includes(action);
    const check=async(value,max)=>{
      const result=await oneRow(db,`INSERT INTO auth_limits VALUES($1,now()+interval '10 minutes',1)
        ON CONFLICT(digest) DO UPDATE SET attempts=CASE WHEN auth_limits.until_at<=now() THEN 1 ELSE auth_limits.attempts+1 END,
        until_at=CASE WHEN auth_limits.until_at<=now() THEN excluded.until_at ELSE auth_limits.until_at END RETURNING attempts`,[digest(action+'|'+value)]);
      requireThat(result.attempts<=max,'잠시 후 다시 시도해 주세요.',429,'RATE_LIMIT');
    };
    await check('ip:'+req.socket.remoteAddress,strict?30:100);
    if(subject){
      const sessionAction=['mfa','mfa-enroll','password','change','email','social','kakao-test','kakao-trial','kakao-trial-cancel','kakao-enroll','unlink','withdraw','team','admin-invite','suspend','restore','brand-profile'].includes(action);
      const owner=sessionAction&&await oneRow(db,'SELECT account_id FROM login_sessions WHERE digest=$1 AND expires_at>now()',[digest(subject)]);
      await check('subject:'+(owner?.account_id||subject),strict?4:10);
    }
    if(Math.random()<0.02)await pruneExpired(db);
  }
  async function accepted(tx,id){
    const rows=(await tx.query(`SELECT DISTINCT ON(policy) policy,version,accepted FROM consent_events
      WHERE account_id=$1 AND policy IN ('service','privacy') ORDER BY policy,id DESC`,[id])).rows;
    return rows.length===2&&rows.every(x=>x.accepted);
  }
  async function load(tx,req,sharedDashboard=false,providers=[]){
    // Readers may overlap. Account changes and deletion of this session still
    // conflict with the locks, so revocation cannot race the authorization check.
    const locks=sharedDashboard?'FOR SHARE OF m FOR KEY SHARE OF l':'FOR NO KEY UPDATE OF m FOR UPDATE OF l';
    const token=read(req,'sid');
    if(!token)return;
    const s=await oneRow(tx,`SELECT m.*,a.nickname,a.auth_subject,l.organization_id,l.id AS sid,l.mfa_at,l.login_provider,
      l.social_reauth_at BETWEEN now()-interval '5 minutes' AND now() AS recent_social,
      l.mfa_at>now()-interval '10 minutes' AS recent,CASE WHEN o.state='verified' AND v.state='verified' AND EXISTS(SELECT FROM members ow WHERE ow.account_id=o.owner_id AND ow.status='ACTIVE') THEN 'verified' ELSE 'pending' END AS verification,o.owner_id=m.account_id AS owner
      FROM login_sessions l JOIN members m USING(account_id) JOIN accounts a ON a.id=m.account_id
      JOIN account_roles r ON r.account_id=m.account_id AND r.role=m.role
      LEFT JOIN organization_checks o USING(organization_id) LEFT JOIN verification_cases v USING(organization_id)
      WHERE l.digest=$1 AND l.expires_at>now() AND l.touched_at>now()-
      CASE WHEN m.role='admin' THEN interval '30 minutes' ELSE interval '7 days' END
      AND (l.login_provider IS NULL OR l.login_provider=ANY($2::text[]))
      AND m.status='ACTIVE' AND (m.verified_at IS NOT NULL OR
        (m.social_verified_at IS NOT NULL AND a.auth_subject IS NULL AND
          EXISTS(SELECT 1 FROM social_identities i WHERE i.account_id=m.account_id AND ${sessionProvider}=ANY($2::text[]))))
      AND (m.role<>'business' OR m.onboarded_at IS NULL OR (o.state IN ('pending','verified')
        AND EXISTS(SELECT 1 FROM memberships WHERE organization_id=l.organization_id AND account_id=m.account_id)))
      ${locks}`,[digest(token),providers]);
    if(!s)return;
    if(s.role==='admin'){
      Object.assign(s,await loadAdminAccess(tx,s.account_id));
      if(!s.adminRoles.length)return;
    }else if(!await accepted(tx,s.account_id))return;
    s.pending=await pending(tx,s.account_id,s.role);
    await tx.query("UPDATE login_sessions SET touched_at=now() WHERE id=$1 AND touched_at<now()-interval '1 minute'",[s.sid]);
    return s;
  }
  async function logout(tx,req,res,id){
    if(id)await tx.query('DELETE FROM login_sessions WHERE account_id=$1',[id]);
    await tx.query('DELETE FROM login_sessions WHERE digest=$1',[digest(read(req,'sid'))]);
    set(res,'sid');
    set(res,'flow');
    set(res,'kakao_flow');
    set(res,'kakao_result');
    set(res,'kakao_trial');
  }
  async function rotate(tx,req,res,s,org=null,mfa=false,socialReauth=false){
    await logout(tx,req,res);
    const token=random(),seconds=s.role==='admin'?(mfa?14400:300):2592000;
    await tx.query(`INSERT INTO login_sessions(digest,account_id,organization_id,expires_at,mfa_at,social_reauth_at,login_provider)
      VALUES($1,$2,$3,now()+$4*interval '1 second',CASE WHEN $5 THEN now() END,CASE WHEN $6 THEN now() END,$7)`,[digest(token),s.account_id,org,seconds,mfa,socialReauth,s.login_provider??null]);
    set(res,'sid',token,seconds);
  }
  const fingerprint=n=>createHmac('sha256',Buffer.from(key,'hex')).update('business:'+n).digest('hex');
  return {fingerprint,accepted,digest,read,set,encrypt,decrypt,limit,load,logout,rotate,factor};
}


// Remove only expired technical credentials. Unfinished members retain their
// consent trail and may recover their own account through the mailbox.
export async function pruneExpired(db){
  await db.exec(`DELETE FROM auth_limits WHERE until_at<=now();
    DELETE FROM auth_links WHERE expires_at<=now();
    DELETE FROM oauth_flows WHERE expires_at<=now();
    DELETE FROM login_sessions WHERE expires_at<=now()`);
}
