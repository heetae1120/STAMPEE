import {localBeta,useGrant} from '../local-beta.mjs';
import {timingSafeEqual} from 'node:crypto';
import {reserve,consume} from '../intents.mjs';
import {updateBrand} from './profile.mjs';
import {checkIsolation} from './isolation.mjs';
import {authorized,reviewedVersions,permittedRecipient,stagingPaymentApproved} from '../activation.mjs';
import {STICKERS} from '../../app/data/catalog.ts';
import {audit} from '../records.mjs';
import {loadAdminAccess,requirePermission} from '../admin-permissions.mjs';
import {requireThat,choice,text,uuid} from '../validation.mjs';
import {evidenceStorage} from '../storage.mjs';
import {registry} from '../compliance/provider.mjs';
import {conversion,stopTracking,guard,bindTracking,paused} from '../measurement.mjs';
import {signupPolicies,signupReview,reaccept} from '../compliance/policies.mjs';
import {access} from '../compliance/common.mjs';
import {security,forbidden,needed,recent,oneRow,sessionProvider} from './security.mjs';
import {identityProvider,deny} from './provider.mjs';
import {recordFailure} from '../operation-health.mjs';
import {social} from './social.mjs';
import {trialBoard,pairTrial} from '../trial-campaigns.mjs';
import {address,password,register,links,findMember,onboard,withdraw,preferences,details,impacts} from './accounts.mjs';

const ok={ok:true};
const safeActor=s=>({id:s.account_id,owner:s.owner,nickname:s.nickname,role:s.role,verification:s.verification,organization_id:s.organization_id});
const status=s=>s?{...safeActor(s),requiredPolicies:s.pending,ready:!!s.onboarded_at,socialOnly:!!s.social_verified_at,recentSocialAuth:!!s.recent_social,mfa:!!s.mfa_at,enrolled:!!s.enrolled_at,
  manage:s.permissions?.includes('admin.permission.manage')&&!!s.mfa_at,verification:s.verification,owner:s.owner}:null;
function full(s,rights=false){
  needed(s);
  requireThat(rights||!s.pending?.length,'개정 정책 동의가 필요해요.',403,'CONSENT_REQUIRED');
  forbidden(s.onboarded_at);
  if(s.role==='admin')forbidden(s.mfa_at);
}
export async function signupReady(tx,c,e){
  if(!c.hosted)return c.mode==='test';
  if(!authorized(c,'signup')||!authorized(c,'email')||!authorized(c,'identity')||(!c.privateBeta&&e.PUBLIC_SIGNUP_ENABLED!=='true'))return false;
  return approvedPolicies(tx,reviewedVersions(c),c.mode==='production');
}
export async function approvedPolicies(tx,versions,strict){
  // Prevent an intervening publication between the readiness check and consent.
  await tx.exec('LOCK TABLE policy_versions IN SHARE MODE');
  return (await signupReview(tx,versions,strict)).every(item=>item.ready);
}
export async function authentication(db,c,{env=process.env,mock,trial=false}={}){
  if(!db.native)throw Error('Native PostgreSQL required');
  const provider=identityProvider(c,env);
  if(c.hosted){
    if(c.schema!=='stampy'||(env.PAYMENT_ENABLED==='true'&&
      !(stagingPaymentApproved(c,env)&&c.gateway?.mode==='TEST'))||
      !env.RESEND_WEBHOOK_SECRET?.startsWith('whsec_'))throw Error('Invalid membership-only runtime');
    await db.transaction(checkIsolation);
    await provider.checkSettings();
    if(c.mode==='staging'){
      const recipient=env.RESEND_ACCOUNT_EMAIL;
      if(!permittedRecipient(c,env,recipient)||recipient!==address(recipient)||
         !/^re_\S+$/.test(env.RESEND_API_KEY)||!/^whsec_\S+$/.test(env.RESEND_WEBHOOK_SECRET))
        throw Error('Staging sender configuration invalid');
      await provider.checkAdminAccess();
    }
  }
  const sec={...security(c,env),origin:c.origin};
  const vault={...sec,objects:evidenceStorage(c,env)};
  const lookup=registry(c,env);
  const oauth=social(c,env,sec,mock,trial);
  const privateTrial=oauth.trial;
  // Only the owner-only staging trial or its loopback fixture can opt in.
  // Regular business verification and purchase gates stay intact.
  const campaigns=privateTrial.enabled&&env.KAKAO_TRIAL_CAMPAIGNS==='true';
  const boardMember=s=>campaigns&&privateTrial.isMember(s)&&!!s.onboarded_at&&!s.pending?.length&&
    (s.role==='reviewer'||s.owner===true);
  if(campaigns&&c.hosted){
    await db.query('SELECT 1 FROM trial_pairs,trial_campaigns,trial_applications LIMIT 0');
    console.info('trial_campaigns_ready');
  }
  if(c.privateBeta&&(privateTrial.enabled||oauth.enabled.length))throw Error('Separate invitation beta required');
  const sessions=privateTrial.enabled?privateTrial.sessionProviders:oauth.enabled;
  const {issue,use}=links(sec,provider);
  // A real provider in staging is restricted to invited testers. A social ticket
  // proves the provider identity only, never ownership of an email address.
  const socialSignup=oauth.enabled.length>0 && (c.hosted
    ? c.publicSocial || c.mode==='staging' && authorized(c,'social') && /^[a-f0-9]{64}$/.test(env.STAGING_SOCIAL_INVITE||'')
    : c.mode==='test' && !!mock);
  function checkInvite(code){
    if(!c.hosted||c.publicSocial)return;
    forbidden(typeof code==='string' && /^[a-f0-9]{64}$/.test(code) &&
      timingSafeEqual(Buffer.from(code),Buffer.from(env.STAGING_SOCIAL_INVITE)));
  }
  async function reauthenticate(s,current){
    if(s?.social_verified_at){
      requireThat(s.recent_social,'먼저 소셜 계정을 다시 확인해 주세요.',403,'SOCIAL_REAUTH');
      return;
    }
    return provider.check(s,current);
  }
  await db.transaction(async tx=>{
    if(await oneRow(tx,"SELECT 1 FROM accounts WHERE id IN ('rookie','operator','active-business') UNION ALL SELECT 1 FROM dev_sessions LIMIT 1"))
      throw Error('Require isolated identity database');
    await tx.exec('INSERT INTO identity_runtime DEFAULT VALUES ON CONFLICT DO NOTHING');
    // Do not resurrect social-only sessions when a disabled provider returns.
    await tx.query(`DELETE FROM login_sessions l USING members m WHERE m.account_id=l.account_id
      AND ((l.login_provider IS NOT NULL AND l.login_provider<>ALL($1::text[])) OR (m.social_verified_at IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM social_identities i WHERE i.account_id=l.account_id AND ${sessionProvider}=ANY($1::text[])
      )))`,[sessions]);
    for(const {id} of STICKERS)await tx.query('INSERT INTO sticker_defs VALUES($1) ON CONFLICT DO NOTHING',[id]);
  });

  async function invite(tx,email,role,by=null){
    await tx.query('SELECT pg_advisory_xact_lock(925092)');
    if(!by)forbidden(!await oneRow(tx,"SELECT 1 FROM members WHERE role='admin' LIMIT 1")&&
      !await oneRow(tx,"SELECT 1 FROM auth_links WHERE purpose='admin' AND expires_at>now()"));
    forbidden(await oneRow(tx,'SELECT 1 FROM admin_roles WHERE id=$1',[role]));
    forbidden(!await findMember(tx,email));
    const previous=await oneRow(tx,`SELECT 1 FROM auth_links WHERE purpose='admin' AND recipient=$1
      AND issued_at>now()-interval '1 minute' AND expires_at>now()`,[email]);
    requireThat(!previous,'잠시 후 다시 초대해 주세요.',429,'RATE_LIMIT');
    await tx.query("DELETE FROM auth_links WHERE recipient=$1 AND purpose='admin'",[email]);
    await audit(tx,by,null,'admin.invite',role,by?'운영자 초대':'최초 최고 관리자 초대');
    return issue(tx,'admin',email,by,{role});
  }
  async function bootstrap(email){
    if(c.hosted)forbidden((env.AUTH_TEST_RECIPIENTS||'').split(',').some(v=>v.trim().toLowerCase()===address(email))&&
      permittedRecipient(c,env,address(email))&&env.ADMIN_INVITE_EMAIL===email&&
      env.APPROVE_OWNER_INVITE===c.mode&&address(email)!=='owner@stampy.test');
    const {mail}=await db.transaction(tx=>invite(tx,address(email),'SUPER_ADMIN'));
    await provider.deliver(mail,db);
  }
  async function admitted(tx,s){
    if(!c.privateBeta||!s||s.role==='admin')return true;
    return !!await oneRow(tx,`SELECT 1 FROM audit_events WHERE actor_id=$1 AND action='beta.signup'
      AND changes->>'privateBeta'='true' AND changes->>'role'=$2`,[s.account_id,s.role]);
  }
  async function signIn(tx,req,res,s){
    forbidden(await admitted(tx,s));
    if((!s.verified_at&&!s.social_verified_at)||s.status!=='ACTIVE')deny();
    if(s.role!=='admin'&&!await sec.accepted(tx,s.account_id))deny();
    if(s.role==='admin'&&!(await loadAdminAccess(tx,s.account_id)).adminRoles.length)deny();
    if(s.role==='business'&&s.onboarded_at){
      const row=await oneRow(tx,`SELECT organization_id FROM memberships JOIN organization_checks USING(organization_id)
        WHERE account_id=$1 AND state<>'restricted' ORDER BY owner_id=$1 DESC,organization_id LIMIT 1`,[s.account_id]);
      if(!row)deny();
      s.organization_id=row.organization_id;
    }
    await sec.rotate(tx,req,res,s,s.organization_id);
    if(s.role!=='admin'){
      await bindTracking(tx,req,s.account_id);
      await conversion(tx,s.account_id,'login');
    }
    if(s.role!=='admin')await tx.query('UPDATE members SET last_login=now() WHERE account_id=$1',[s.account_id]);
    return {role:s.role,ready:!!s.onboarded_at};
  }
  async function callback(req,res,url,providerName){
    if(providerName==='kakao'&&url.searchParams.getAll('state').some(v=>v.startsWith('ks.')||v.startsWith('kr.')))
      return privateTrial.callback(db,req,res,url);
    if(providerName==='kakao'&&url.searchParams.getAll('state').some(v=>v.startsWith('kt.')))
      return oauth.owner.callback(db,req,res,url);
    let location='/login?social=error',reauth=false;
    try{
      const identity=await oauth.exchange(db,req,url,providerName);
      location=await db.transaction(async tx=>{
        const s=await sec.load(tx,req,false,sessions);
        if(identity.session){
          full(s,!!s?.social_verified_at);
          forbidden(identity.session===s.sid&&s.role!=='admin');
          if(s.social_verified_at&&!identity.link){
            reauth=true;
            forbidden(await oneRow(tx,`SELECT 1 FROM social_identities WHERE account_id=$1 AND provider=$2
              AND subject=$3 FOR UPDATE`,[s.account_id,identity.provider,identity.subject]));
            await audit(tx,s.account_id,null,'social.reauth',providerName,'본인 재확인');
            await sec.rotate(tx,req,res,s,s.organization_id,false,true);
            return '/account?reauth=1';
          }
          forbidden(identity.link&&!s.pending.length&&!privateTrial.isMember(s));
          if(s.social_verified_at)await reauthenticate(s);
          await oauth.link(tx,s.account_id,identity);
          await audit(tx,s.account_id,null,'social.link',providerName,'연결 확인');
          await sec.rotate(tx,req,res,s,s.organization_id);
          return '/account';
        }
        forbidden(!s);
        const row=await oneRow(tx,`SELECT m.* FROM social_identities i JOIN members m USING(account_id)
          WHERE provider=$1 AND subject=$2 FOR UPDATE OF m,i`,[identity.provider,identity.subject]);
        if(!row){
          await oauth.hold(tx,res,identity);
          return '/signup';
        }
        forbidden(row.role!=='admin');
        row.login_provider=providerName;
        await signIn(tx,req,res,row);
        return row.onboarded_at?(row.role==='business'?'/business':'/my'):'/onboarding';
      });
    }catch(error){
      res.removeHeader('Set-Cookie');
      sec.set(res,'flow');
      if(error.code!=='SOCIAL_CANCELLED'&&['kakao','naver'].includes(providerName))
        await recordFailure(db,c.mode,{scope:providerName,category:error.name==='TimeoutError'?'unavailable':'rejected'});
      const path=reauth?'/account':'/login';
      location=path+'?social='+(error.code==='SOCIAL_CANCELLED'?'cancelled':'error');
    }
    res.writeHead(303,{location,'Cache-Control':'no-store','Referrer-Policy':'no-referrer'});
    res.end();
  }
  async function actor(tx,req,path,required){
    const s=await sec.load(tx,req,req.method==='GET'&&path==='/admin/console/dashboard',sessions);
    tx.vault=vault;
    if(c.privateBeta)tx.betaRecipient=email=>permittedRecipient(c,env,email);
    tx.registry=lookup;
    forbidden(await admitted(tx,s));
    tx.member=s;
    tx.identify?.(s?.account_id??null);
    tx.reauthenticate=current=>reauthenticate(s,current);
    if(!required&&(!s||s.pending.length||!s.onboarded_at||s.role==='admin'&&!s.mfa_at))return null;
    full(s,path==='/privacy'||path.startsWith('/privacy/')||path.startsWith('/reviewer/usage/'));
    if(path.startsWith('/reviewer/')||path.startsWith('/me/applications/')||path==='/me/activity')forbidden(s.role==='reviewer');
    if(path.startsWith('/admin/'))forbidden(s.role==='admin');
    if(s.role==='admin'&&/\/(settings|rewards|redemptions|marketing|operations|commerce|verification|evidence|privacy|retention|policies|channels|shipping|roles|stamps\/adjust|private|reveal|refunds|reviewer-support|business-inquiries|support|disputes)(\/|$)/.test(path))recent(s);
    if(s.role==='business'){
      if(!s.owner&&path==='/business/settings'&&req.method!=='GET')forbidden(false);
      if(s.verification!=='verified'){
        const allowed=(req.method==='GET'&&/^\/business\/commerce\/orders(\/[^/]+)?$/.test(path))||/^\/business\/commerce\/orders\/[^/]+\/(refunds|recover|cancel)$/.test(path)||/^\/(privacy(?:\/(requests|export))?|evidence\/[^/]+\/(ticket|download)|business\/(commerce\/(catalog|quote)|entitlement|verification(?:\/.*)?))$/.test(path)||/^\/(me|meta|services\/[^/]+|business\/(directory\/(brands|venues)(\/[^/]+)?|settings|inquiries|notifications|campaigns(\/[^/]+)?))$/.test(path);
        if(required)requireThat(allowed,'사업자 인증 후 이용할 수 있어요.',403,'VERIFICATION_PENDING');
      }
    }
    return safeActor(s);
  }
  async function request(req,res,action,b,requestId){
    const get=req.method==='GET';
    const reads=['status','account','impact'];
    requireThat(get?reads.includes(action)||action==='trial-campaigns':req.method==='POST'&&!reads.includes(action),'요청을 확인해 주세요.',405);
    if(!get&&!['logout','logout-all'].includes(action)){
      requireThat(['signup','admin-accept','login','resend','forgot','verify','reset','social','social-cancel','kakao-test','kakao-trial','kakao-enroll','kakao-trial-cancel','mfa-enroll','mfa',
        'reconsent','onboard','join','revoke','admin-invite','suspend','restore','brand-profile','password','team','switch','preferences','email','change',
        'unlink','withdraw','trial-campaigns'].includes(action),'요청을 확인해 주세요.',404,'NOT_FOUND');
      const email=typeof b.email==='string'?b.email.trim().toLowerCase():null;
      if(c.journey&&['signup','email'].includes(action))
        requireThat(email!=='owner@stampy.test','실습 관리자 전용 주소예요. 다른 가상 주소를 사용해 주세요.',409,'DUPLICATE');
      const subject=['signup','login','forgot','resend'].includes(action)?email:
        ['verify','reset','admin-accept'].includes(action)?text(b.token,'token',64):sec.read(req,'sid');
      await sec.limit(db,req,action,subject);
    }
    const socialOnly=action==='signup'&&b.socialOnly===true;
    const intent=!socialOnly&&['signup','admin-accept'].includes(action)?await reserve(db,'identity'):null;
    let externalStarted=false;
    const result=await db.transaction(async tx=>{
      if(intent){
        tx.beforeCreate=()=>{externalStarted=true};
        await consume(tx,intent,'identity');
        tx.intent=intent;
      }
      tx.requestId=requestId;
      let s=await sec.load(tx,req,false,sessions);
      tx.vault=vault;
      // Auth endpoints do not pass through actor(). Apply the same admission
      // check before reading any profile or changing account settings.
      if(action!=='logout'&&!await admitted(tx,s)){
        forbidden(action==='status');
        await stopTracking(tx,s.account_id);
        await sec.logout(tx,req,res);
        s=undefined;
      }
      if(action==='status'){
        const signupEnabled=!privateTrial.enabled&&await signupReady(tx,c,env)&&!await paused(tx,'signup');
        const {docs,version}=signupEnabled?await signupPolicies(tx):{};
        return {user:status(s),freeRecruitment:c.freeRecruitment||undefined,resumeSignup:!s&&signupEnabled&&sec.read(req,'joining')==='verify'||undefined,privateBeta:c.privateBeta||undefined,localBeta:localBeta(c)||undefined,signupEnabled,socialSignupEnabled:socialSignup&&signupEnabled,inviteRequired:c.hosted&&!c.publicSocial&&socialSignup,sandbox:!c.hosted,providers:oauth.enabled,pending:(await oauth.pending(tx,req))?.provider,
          // Display hint only. The storage adapter and organization checks still guard every operation.
          betaEvidence:(c.privateBeta||c.publicSocial)&&s?.role==='business'&&s.owner&&vault.objects.configured||undefined,
          trialEntry:privateTrial.enabled&&!s&&!await paused(tx,'signup')||undefined,
          trialExistingOnly:privateTrial.existingOnly||undefined,
          trialCampaigns:boardMember(s)||undefined,
          trialMember:privateTrial.isMember(s)||undefined,kakaoTrial:await privateTrial.status(tx,req,s),
          kakaoTest:oauth.owner.status(req,s),policy:signupEnabled?version:null,docs:signupEnabled?docs:[]};
      }
      if(s&&['account','brand-profile','onboard','email','change','password','preferences','withdraw','unlink'].includes(action))
        await access(tx,s.account_id,s.account_id,'account.'+action);
      if(action==='logout'){if(s)await stopTracking(tx,s.account_id);await sec.logout(tx,req,res);return ok}
      if(action==='social-cancel')return oauth.cancel(tx,req,res);
      if(action==='signup'){
        await guard(tx,'signup');
        requireThat(!privateTrial.enabled&&await signupReady(tx,c,env),'필수 정책과 공개 가입 절차 검토 중입니다.',403,'POLICIES_PENDING');
        forbidden(!s);
        const grant=localBeta(c)||c.privateBeta?await useGrant(tx,b,!!c.privateBeta):null;
        const identity=b.social===true&&await oauth.pending(tx,req,true);
        if(b.social===true)forbidden(identity&&(!c.hosted||socialOnly));
        if(identity){
          await tx.query('SELECT pg_advisory_xact_lock(hashtext($1))',[identity.provider+identity.subject]);
          forbidden(!await oneRow(tx,'SELECT 1 FROM social_identities WHERE provider=$1 AND subject=$2',[identity.provider,identity.subject]));
          identity.bind=(tx,id)=>oauth.link(tx,id,identity);
        }
        if(socialOnly){
          forbidden(socialSignup&&identity&&identity.provider===b.provider);
          checkInvite(b.invite);
          const {id,member}=await register(tx,b,{...identity,socialOnly:true},provider);
          await bindTracking(tx,req,id);
          await conversion(tx,id,member.role==='business'?'business_signup_complete':'sign_up_complete',{key:'verified'});
          member.login_provider=identity.provider;
          return signIn(tx,req,res,member);
        }
        if(c.hosted)requireThat(permittedRecipient(c,env,address(b.email)),'가입 대상 주소를 확인해 주세요.',403,'MAIL_SCOPE');
        const {id,email}=await register(tx,b,identity,provider);
        if(grant)await audit(tx,id,null,'beta.signup',grant,'제한 가입 신청',{role:b.role,privateBeta:!!c.privateBeta});
        await bindTracking(tx,req,id);
        sec.set(res,'flow');
        return issue(tx,'verify',email,id);
      }
      if(action==='admin-accept'){
        const link=await use(tx,b.token,'admin');
        if(link.account_id)forbidden(await oneRow(tx,`SELECT 1 FROM members JOIN admin_role_assignments USING(account_id)
          WHERE account_id=$1 AND status='ACTIVE' AND role_id='SUPER_ADMIN'`,[link.account_id]));
        await register(tx,b,null,provider,link);
        return ok;
      }
      if(['login','resend','forgot','verify','reset'].includes(action)){
        const email=address(b.email);
        const m=await findMember(tx,email);
        if(action==='resend')return m?.status==='EMAIL_UNVERIFIED'?issue(tx,'verify',email,m.account_id):ok;
        if(action==='forgot')return ['ACTIVE','EMAIL_UNVERIFIED'].includes(m?.status)&&m.role!=='admin'?
          issue(tx,'reset',email,m.account_id):ok;
        if(action==='login'){
          if(!m||!!b.admin!==(m.role==='admin'))deny();
          await provider.check(m,b.password);
          return signIn(tx,req,res,m);
        }
        const link=await use(tx,b.token,action);
        forbidden(m&&link.account_id===m.account_id&&link.recipient===email&&m.role!=='admin');
        if(action==='verify'){
          forbidden(m.status==='EMAIL_UNVERIFIED');
          await provider.check(m,b.password,true);
          await provider.update(m,{email_confirm:true});
          await tx.query("UPDATE members SET verified_at=now(),status='ACTIVE' WHERE account_id=$1",[m.account_id]);
          await conversion(tx,m.account_id,m.role==='business'?'business_signup_complete':'sign_up_complete',{key:'verified'});
        }else{
          forbidden(['ACTIVE','EMAIL_UNVERIFIED'].includes(m.status));
          await provider.update(m,{password:password(b)});
          await invalidate(tx,m.account_id,req,res);
          if(m.status==='EMAIL_UNVERIFIED'){
            await tx.query("DELETE FROM auth_links WHERE account_id=$1 AND purpose='verify'",[m.account_id]);
            return issue(tx,'verify',email,m.account_id);
          }
        }
        return ok;
      }
      if(action==='trial-campaigns'){
        full(s);
        forbidden(boardMember(s));
        return trialBoard(tx,s,get?undefined:b);
      }
      if(action==='kakao-trial')return privateTrial.begin(tx,res,s,b);
      if(action==='kakao-trial-cancel')return privateTrial.cancel(tx,res,s);
      if(action==='kakao-enroll'){
        const member=await privateTrial.enroll(tx,req,s,b,oauth.link,campaigns?pairTrial:undefined);
        return signIn(tx,req,res,member);
      }
      if(action==='social'){
        if(s){
          full(s,!!s.social_verified_at);
          forbidden(s.role!=='admin');
          if(s.social_verified_at&&b.link===true){
            forbidden(!privateTrial.isMember(s)&&!s.pending.length&&!b.reauth);
            await reauthenticate(s);
            forbidden(!await oneRow(tx,'SELECT 1 FROM social_identities WHERE account_id=$1 AND provider=$2',[s.account_id,b.provider]));
          }else if(s.social_verified_at){
            forbidden(b.reauth===true&&!b.link&&await oneRow(tx,
              'SELECT 1 FROM social_identities WHERE account_id=$1 AND provider=$2',[s.account_id,b.provider]));
            await tx.query('UPDATE login_sessions SET social_reauth_at=NULL WHERE id=$1',[s.sid]);
            if(privateTrial.isMember(s)){
              forbidden(b.provider==='kakao');
              return privateTrial.recheck(tx,res,s);
            }
          }else{
            forbidden(b.link===true&&!b.reauth);
            await provider.check(s,b.password);
          }
        }else forbidden(!b.link&&!b.reauth);
        return oauth.begin(tx,res,b.provider,s,b.link===true);
      }
      needed(s);
      const id=s.account_id;
      if(s.social_verified_at&&['password','email','change','team','join'].includes(action))forbidden(false);
      if(action==='reconsent')return reaccept(tx,s,b);
      const rights=['account','impact','withdraw','logout-all','revoke','preferences'].includes(action);
      if(s.pending.length&&!rights)forbidden(false);
      if(action==='mfa-enroll')return sec.factor(tx,s);
      if(action==='mfa'){
        await sec.factor(tx,s,text(b.code,'code',6));
        await sec.rotate(tx,req,res,s,null,true);
        await tx.query('UPDATE members SET last_login=now() WHERE account_id=$1',[id]);
        await audit(tx,id,null,'admin.mfa',id,s.enrolled_at?'인증 확인':'인증 앱 등록');
        return ok;
      }
      if(action==='onboard'||action==='join'){
        const link=action==='join'?await use(tx,b.token,'team'):null;
        await onboard(tx,s,b,link);
        if(s.role==='reviewer')await conversion(tx,s.account_id,'reviewer_onboarding_complete',{key:'onboard'});
        await sec.rotate(tx,req,res,s,s.organization_id);
        return ok;
      }
      full(s,rights);
      if(action==='kakao-test')return oauth.owner.begin(tx,res,s);
      if(action==='account')return details(tx,s);
      if(action==='revoke'){
        await tx.query('DELETE FROM login_sessions WHERE id=$1 AND account_id=$2',[uuid(b.id),id]);
        return ok;
      }
      if(action==='logout-all'){await stopTracking(tx,id);await sec.logout(tx,req,res,id);return ok}
      if(action==='admin-invite'||action==='suspend'||action==='restore'){
        requirePermission(s,'admin.permission.manage');
        recent(s);
        forbidden(s.adminRoles.includes('SUPER_ADMIN'));
        if(action==='admin-invite')return invite(tx,address(b.email),text(b.role,'role',40),id);
        const target=uuid(b.id);
        forbidden(target!==id);
        const restoring=action==='restore';
        const updated=await oneRow(tx,
          'UPDATE members SET status=$2 WHERE account_id=$1 AND status=$3 AND (verified_at IS NOT NULL OR social_verified_at IS NOT NULL) RETURNING account_id',
          [target,restoring?'ACTIVE':'SUSPENDED',restoring?'SUSPENDED':'ACTIVE']);
        forbidden(updated);
        await tx.query('DELETE FROM login_sessions WHERE account_id=$1',[target]);
        await tx.query('DELETE FROM auth_links WHERE account_id=$1',[target]);
        await audit(tx,id,null,'account.'+action,target,text(b.reason,'reason',300));
        return ok;
      }
      if(action==='password'){
        if(s.role==='admin')recent(s);
        await provider.check(s,b.current);
        await provider.update(s,{password:password(b)});
        await invalidate(tx,id,req,res);
        return ok;
      }
      forbidden(s.role!=='admin');
      if(action==='brand-profile')return updateBrand(tx,s,b);
      if(action==='team'){
        forbidden(s.role==='business'&&s.owner);
        return issue(tx,'team',address(b.email),id,{organization:s.organization_id});
      }
      if(action==='switch'){
        forbidden(s.role==='business'&&await oneRow(tx,`SELECT 1 FROM memberships JOIN organization_checks USING(organization_id)
          WHERE account_id=$1 AND organization_id=$2 AND state<>'restricted'`,[id,text(b.organization,'organization',80)]));
        await sec.rotate(tx,req,res,s,b.organization);
        return ok;
      }
      if(action==='preferences'){await preferences(tx,id,b);return ok}
      if(action==='impact')return impacts(tx,id);
      if(['email','change','unlink','withdraw'].includes(action)){
        await reauthenticate(s,b.current);
        if(action==='email'){
          const to=address(b.email);
          forbidden(!await findMember(tx,to));
          return issue(tx,'change',to,id);
        }
        if(action==='change'){
          const link=await use(tx,b.token,'change');
          forbidden(link.account_id===id&&!await findMember(tx,link.recipient));
          await provider.update(s,{email:link.recipient,email_confirm:true});
          await tx.query('UPDATE members SET email=$2 WHERE account_id=$1',[id,link.recipient]);
        }
        if(action==='unlink'){
          const name=choice(b.provider,'provider',['kakao','naver']);
          forbidden(s.role!=='admin'&&!privateTrial.isMember(s));
          // load() holds a member lock. Concurrent removals cannot both pass.
          if(s.social_verified_at)requireThat(await oneRow(tx,
            'SELECT 1 FROM social_identities WHERE account_id=$1 AND provider<>$2 AND provider=ANY($3::text[])',
            [id,name,oauth.enabled]),'사용할 수 있는 로그인 수단을 하나 이상 남겨 주세요.',409,'LAST_LOGIN');
          forbidden(await oneRow(tx,'DELETE FROM social_identities WHERE account_id=$1 AND provider=$2 RETURNING provider',[id,name]));
          await audit(tx,id,null,'social.unlink',name,s.social_verified_at?'소셜 본인 확인':'비밀번호 확인');
        }
        if(action==='withdraw')forbidden(b.confirm===true);
        if(action==='withdraw')await stopTracking(tx,id);
        const response=action==='withdraw'?await withdraw(tx,id):ok;
        if(response.status==='WITHDRAWN'&&privateTrial.isMember(s))
          await tx.query("DELETE FROM social_identities WHERE account_id=$1 AND provider='kakao' AND subject LIKE 'trial:%'",[id]);
        await invalidate(tx,id,req,res);
        return response;
      }
      requireThat(false,'요청을 확인해 주세요.',404,'NOT_FOUND');
    }).catch(async error=>{
      // Input errors must not fill the reconciliation queue. Once creation
      // was attempted, only the reservation worker can decide the outcome.
      if(intent&&!externalStarted)await db.query("DELETE FROM external_intents WHERE id=$1 AND kind='identity'",[intent]).catch(()=>{});
      throw error;
    });
    // A non-identifying navigation hint. It never authorizes signup or resend.
    if(action==='signup'&&result?.mail)sec.set(res,'joining','verify',1800);
    if(['verify','login','logout','logout-all'].includes(action)&&sec.read(req,'joining'))sec.set(res,'joining');
    if(result?.mail){
      await provider.deliver(result.mail,db);
      return {ok:true,...(action==='reset'?{status:'VERIFY_EMAIL'}:{})};
    }
    return result;
  }
  async function invalidate(tx,id,req,res){
    await tx.query("DELETE FROM auth_links WHERE account_id=$1 AND purpose IN ('reset','change')",[id]);
    await sec.logout(tx,req,res,id);
  }
  const limitPrivacy=(db,req)=>sec.limit(db,req,'privacy',sec.read(req,'sid'));
  return {request,callback,actor,bootstrap,limitPrivacy};
}
