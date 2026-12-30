import {audit} from '../records.mjs';
import {guard,paused} from '../measurement.mjs';
import {signupPolicies} from '../compliance/policies.mjs';
import {choice,requireThat} from '../validation.mjs';
import {forbidden,oneRow,random} from './security.mjs';
import {register} from './accounts.mjs';

const roles=['business','reviewer'];
const version='owner-v1';
const cookie='kakao_trial';
const signup={provider:'kakao_trial',prefix:'ks.',cookie};
const reauth={provider:'kakao_reauth',prefix:'kr.',cookie};
const sessionProviders=['kakao_trial'];
const consentError='시험 가입 안내와 필수 동의를 다시 확인해 주세요.';

// The privileged invitation is the live owner session, never a shareable URL.
// A separate, one-use ticket preserves that session until the user confirms
// the role. Switching to a member then invalidates the old session atomically.
export function kakaoTrial(sec,client,owner,start,verify,existingOnly=true){
  const enabled=!!client;
  const isMember=s=>enabled&&!!s?.social_verified_at&&roles.includes(s.role);
  const requireOwner=s=>{forbidden(enabled);owner.requireOwner(s)};
  const keyFor=id=>sec.digest('stampy:kakao-trial:'+client.client.client_id+':'+id);
  const scoped=(key,role)=>'trial:v1:'+role+':'+sec.digest('stampy:trial-role:'+role+':'+key);
  async function policies(tx){
    const policies=await signupPolicies(tx);
    requireThat(policies.version==='test-09b','시험 가입 정책을 확인하고 있어요.',403,'POLICIES_PENDING');
    return policies.docs.filter(doc=>doc.policy!=='marketing');
  }
  async function clear(tx,res,s){
    await tx.query("DELETE FROM oauth_flows WHERE session_id=$1 AND provider IN ('kakao_trial','kakao_reauth')",[s.sid]);
    sec.set(res,cookie);
    return {ok:true};
  }
  async function cancel(tx,res,s){
    forbidden(enabled&&owner.eligible(s));
    return clear(tx,res,s);
  }
  async function begin(tx,res,s,b){
    requireOwner(s);
    await guard(tx,'signup');
    await policies(tx);
    requireThat(b.privacy===true&&b.version===version,consentError,422,'CONSENT');
    await clear(tx,res,s);
    await audit(tx,s.account_id,null,'admin.kakao_trial_start','kakao','시험 가입 인증 동의',{version});
    return start(tx,res,s,signup);
  }
  async function recheck(tx,res,s){
    forbidden(isMember(s)&&s.onboarded_at);
    await clear(tx,res,s);
    return start(tx,res,s,reauth);
  }
  async function pending(tx,req,s,consume=false){
    if(!s.recent||!sec.read(req,cookie))return;
    return oneRow(tx,(consume?'DELETE':'SELECT subject')+
      ` FROM oauth_flows WHERE provider='kakao_trial' AND session_id=$1 AND digest=$2
        AND verifier IS NULL AND subject IS NOT NULL AND expires_at>now()`+(consume?' RETURNING subject':''),
      [s.sid,sec.digest(sec.read(req,cookie))]);
  }
  async function status(tx,req,s){
    if(!enabled||!owner.eligible(s)||await paused(tx,'signup'))return;
    const ticket=await pending(tx,req,s);
    const existing=[];
    if(ticket){
      const subjects=roles.map(role=>scoped(ticket.subject,role));
      const {rows}=await tx.query(`SELECT subject FROM social_identities JOIN members m USING(account_id)
        WHERE provider='kakao' AND subject=ANY($1::text[])
          AND (NOT $2::boolean OR (m.status='ACTIVE' AND m.role='business' AND m.onboarded_at IS NOT NULL
            AND m.social_verified_at IS NOT NULL AND subject=$3))`,[subjects,existingOnly,subjects[0]]);
      for(const row of rows)existing.push(roles[subjects.indexOf(row.subject)]);
    }
    return {version,recent:!!s.recent,pending:!!ticket,existing,existingOnly:existingOnly||undefined,docs:ticket?await policies(tx):[]};
  }
  async function callback(db,req,res,url){
    const state=url.searchParams.get('state');
    const mode=state?.startsWith(reauth.prefix)?reauth:signup;
    const enrolling=mode===signup;
    const report={cleanupFailed:false};
    const actor=async tx=>{
      const s=await sec.load(tx,req,false,sessionProviders);
      if(enrolling){
        requireOwner(s);
        await guard(tx,'signup');
      }else forbidden(isMember(s)&&s.onboarded_at);
      return s;
    };
    let location='/account?trial=error#kakao-signup';
    try{
      forbidden(enabled&&url.origin+url.pathname===client.redirect&&url.searchParams.getAll('state').length===1&&
        state?.startsWith(mode.prefix)&&sec.read(req,cookie));
      const flow=await db.transaction(async tx=>{
        const s=await actor(tx);
        return oneRow(tx,`DELETE FROM oauth_flows WHERE provider=$1 AND digest=$2 AND browser=$3
          AND session_id=$4 AND verifier IS NOT NULL AND subject IS NULL AND expires_at>now()
          RETURNING session_id,verifier`,[mode.provider,sec.digest(state),sec.digest(sec.read(req,cookie)),s.sid]);
      });
      forbidden(flow);
      // No DB locks across the Kakao requests. Never persist a raw member number.
      const key=keyFor(await verify(url,flow,report));
      forbidden(!report.cleanupFailed);
      location=await db.transaction(async tx=>{
        const s=await actor(tx);
        forbidden(s.sid===flow.session_id);
        if(!enrolling){
          forbidden(await oneRow(tx,`SELECT 1 FROM social_identities WHERE provider='kakao'
            AND account_id=$1 AND subject=$2 FOR UPDATE`,[s.account_id,scoped(key,s.role)]));
          await audit(tx,s.account_id,null,'social.reauth','kakao','시험 계정 재인증');
          await sec.rotate(tx,req,res,s,s.organization_id,false,true);
          return '/account?reauth=1';
        }
        await policies(tx);
        const ticket=random();
        await tx.query(`INSERT INTO oauth_flows(digest,browser,provider,session_id,subject,expires_at)
          VALUES($1,$1,'kakao_trial',$2,$3,least(now()+interval '10 minutes',$4::timestamptz+interval '10 minutes'))`,
          [sec.digest(ticket),s.sid,key,s.mfa_at]);
        await audit(tx,s.account_id,null,'admin.kakao_trial','kakao','시험 가입 인증 완료',{version,result:'success'});
        sec.set(res,cookie,ticket,600);
        return '/signup?trial=kakao';
      });
    }catch(error){
      res.removeHeader('Set-Cookie');
      const outcome=report.cleanupFailed?'cleanup':error.code==='SOCIAL_CANCELLED'?'cancelled':'error';
      location=enrolling?'/account?trial='+outcome+'#kakao-signup':
        '/account?social='+(outcome==='cancelled'?'cancelled':'error');
    }
    res.writeHead(303,{location,'Cache-Control':'no-store','Referrer-Policy':'no-referrer'});
    res.end();
  }
  async function enroll(tx,req,s,b,link,pair){
    requireOwner(s);
    await guard(tx,'signup');
    const role=choice(b.role,'role',roles);
    requireThat(b.privacy===true&&b.service===true&&b.social===true&&b.version===version,consentError,422,'CONSENT');
    forbidden(!b.email&&!b.password&&!b.confirm&&!b.marketing&&(!b.provider||b.provider==='kakao'));
    const ticket=await pending(tx,req,s,true);
    forbidden(ticket);
    await tx.exec('LOCK TABLE policy_versions IN SHARE MODE');
    await policies(tx);
    const subject=scoped(ticket.subject,role);
    // Only a freshly consumed owner ticket can establish a pair. The other
    // account is derived here, never supplied in a URL or by a member.
    const otherRole=role==='business'?'reviewer':'business';
    await tx.query('SELECT pg_advisory_xact_lock(hashtext($1))',[subject]);
    const existing=await oneRow(tx,`SELECT m.* FROM social_identities i JOIN members m USING(account_id)
      WHERE i.provider='kakao' AND i.subject=$1 FOR UPDATE OF m,i`,[subject]);
    if(existingOnly)requireThat(role==='business'&&existing?.status==='ACTIVE'&&existing.onboarded_at&&
      existing.role===role&&isMember(existing),'등록된 브랜드 계정으로만 로그인할 수 있어요.',403,'EXISTING_BRAND_ONLY');
    if(existing){
      forbidden(isMember(existing)&&existing.role===role);
      await audit(tx,existing.account_id,null,'kakao_trial.login','kakao','시험 계정 로그인',{role,version});
      if(pair&&!existingOnly)await pair(tx,existing,scoped(ticket.subject,otherRole));
      return existing;
    }
    const identity={provider:'kakao',subject,socialOnly:true,bind:(tx,id)=>link(tx,id,identity)};
    const {member}=await register(tx,{role,service:true,privacy:true,marketing:false,version:'test-09b'},identity);
    await tx.query(`INSERT INTO consent_events(account_id,policy,version,effective_on,accepted)
      VALUES($1,'kakao_trial',$2,(now() AT TIME ZONE 'Asia/Seoul')::date,true)`,[member.account_id,version]);
    await audit(tx,member.account_id,null,'kakao_trial.signup','kakao','시험 계정 가입',{role,version});
    if(pair)await pair(tx,member,scoped(ticket.subject,otherRole));
    return member;
  }
  return {enabled,existingOnly:enabled&&existingOnly,sessionProviders,isMember,begin,recheck,status,callback,cancel,enroll};
}
