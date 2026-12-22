import {authorized,permittedRecipient} from '../activation.mjs';
import {deliverMail,stageMail} from '../delivery.mjs';
import {decodeJwt} from 'jose';
import {AuthClient} from '@supabase/auth-js';
import {randomUUID} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import {requireThat} from '../validation.mjs';
import {adapters} from '../providers.mjs';

// Namespace synthetic messages so parallel test processes never open another run's mail.
export const inboxPrefix=process.env.NODE_TEST_CONTEXT?randomUUID()+'-':'';
export const deny=()=>requireThat(false,'이메일과 비밀번호 또는 계정 상태를 확인해 주세요.',401,'CREDENTIALS');
export function identityProvider(c,e,transport=fetch){
  const local=!c.hosted && c.mode==='test';
  const url=local?e.SUPABASE_AUTH_URL:e.SUPABASE_URL+'/auth/v1';
  if(c.selected.AUTH!=='supabase'||!e.SUPABASE_SERVER_SECRET_KEY||!e.SUPABASE_PUBLISHABLE_KEY||
    !(local ? url===(c.journey?.authUrl??'http://127.0.0.1:59999') && c.selected.EMAIL==='outbox' :
      c.hosted && ((authorized(c,'identity')&&authorized(c,'email'))||(c.mode==='staging'&&process.env.NODE_TEST_CONTEXT&&transport!==fetch)) && /^https:\/\/[a-z0-9-]+\.supabase\.co\/auth\/v1$/.test(url) &&
      c.selected.EMAIL==='resend' && e.RESEND_API_KEY && e.EMAIL_FROM && e.AUTH_SEND_ENABLED==='true'))
    throw Error('Auth configuration incomplete or policies pending');
  // Opaque sb_* API keys are not JWTs. GoTrue user tokens are set by auth-js.
  const headers=key=>key.startsWith('sb_')?{apikey:key}:{apikey:key,Authorization:'Bearer '+key};
  async function checkSettings(){
    try{
      const response=await transport(url+'/settings',{headers:headers(e.SUPABASE_PUBLISHABLE_KEY),
        signal:AbortSignal.timeout(6000),redirect:'error'});
      const settings=await response.json();
      if(response.ok&&settings.disable_signup===true&&settings.mailer_autoconfirm===false&&
          settings.external?.email===true&&!settings.external.anonymous_users)return;
    }catch{
      // Never expose the provider response or credentials to callers.
    }
    fail();
  }
  const client=key=>new AuthClient({url,headers:headers(key),
    autoRefreshToken:false,persistSession:false,detectSessionInUrl:false,
    fetch:async(input,init)=>{
      try{return await transport(input,{...init,signal:AbortSignal.timeout(8000),redirect:'error'})}
      catch{return Response.json({message:'Unavailable'},{status:503})}
    }});
  const admin=client(e.SUPABASE_SERVER_SECRET_KEY).admin;
  const fail=()=>requireThat(false,'인증 요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요.',503,'IDENTITY');
  const {email}=adapters(c);
  return {
    checkSettings,
    async checkAdminAccess(){
      // Confirm the hosted credential can access Auth administration. Discard
      // the response immediately. No accounts, links or emails are created.
      const {data,error}=await admin.listUsers({page:1,perPage:1});
      if(error||!Array.isArray(data?.users))throw Error('Auth admin access unavailable');
    },
    async matchReservations(ids){
      const matches=new Map();
      for(let page=1;;page++){
        const {data,error}=await admin.listUsers({page,perPage:100});
        if(error||!data?.users)fail();
        for(const user of data.users){
          const id=user.app_metadata?.stampy_intent;
          if(!ids.has(id))continue;
          if(matches.has(id))fail();
          matches.set(id,user.id);
        }
        if(!data.users.length||data.users.length<100)return matches;
      }
    },
    removeTestReservation:local?async(subject,id)=>{
      const {data,error}=await admin.getUserById(subject);
      if(error||data.user?.app_metadata?.stampy_intent!==id)fail();
      if((await admin.deleteUser(subject)).error)fail();
    }:null,
    async create(address,password,confirmed=false,intent){
      if(c.hosted&&transport===fetch){
        requireThat(permittedRecipient(c,e,address),'가입 대상 주소를 확인해 주세요.',403,'MAIL_SCOPE');
        await checkSettings();
      }
      const {data,error}=await admin.createUser({email:address,password,email_confirm:confirmed,...(intent?{app_metadata:{stampy_intent:intent}}:{})});
      if(error||!data.user?.id)fail();
      return data.user.id;
    },
    async update(member,attributes){
      const {data,error}=await admin.updateUserById(member.auth_subject,attributes);
      if(error||data.user?.id!==member.auth_subject||data.user.email!==(attributes.email??member.email)||
        (!data.user.email_confirmed_at&&!(member.status==='EMAIL_UNVERIFIED'&&attributes.password)))fail();
    },
    async check(member,password,pending=false){
      if(typeof password!=='string'||!password||Buffer.byteLength(password)>72)deny();
      const auth=client(e.SUPABASE_PUBLISHABLE_KEY);
      const {data,error}=await auth.signInWithPassword({email:member.email,password});
      if(error?.code==='email_not_confirmed' && member.status==='EMAIL_UNVERIFIED'){
        if(pending)return;
        requireThat(false,'메일함에서 이메일 인증을 먼저 완료해 주세요.',403,'VERIFY_EMAIL');
      }
      if(error?.status>=500)fail();
      if(error||!data.session)deny();
      // GoTrue validates this token online. Never persist or forward either token.
      const result=await auth.getUser(data.session.access_token);
      const logout=await auth.signOut({scope:'local'});
      if(logout.error||result.error)fail();
      // Inspect only after getUser has verified the exact token with the fixed GoTrue server.
      const claims=decodeJwt(data.session.access_token);
      if(claims.iss!==url||claims.sub!==member.auth_subject||claims.aud!=='authenticated'||
        !Number.isFinite(claims.exp)||claims.exp<=Date.now()/1000)deny();
      const user=result.data.user;
      if(!user?.email_confirmed_at||user.email!==member.email||user.id!==member.auth_subject||user.aud!=='authenticated')deny();
    },
    async queue(tx,mail){
      requireThat(permittedRecipient(c,e,mail.to),'발송 대상 주소를 확인해 주세요.',403,'MAIL_SCOPE');
      await stageMail(tx,mail);
      if(local && mail.accountId && ['reset','verify'].includes(mail.template))
        await email.send(tx,mail,randomUUID());
    },
    async deliver(mail,db){
      return deliverMail(db,c,e,mail,async()=>{
        const inbox=(c.journey?.dir??'.stampy-local')+'/inbox';
        await mkdir(inbox,{recursive:true,mode:0o700});
        await writeFile(inbox+'/'+(c.journey?'':inboxPrefix)+randomUUID()+'.json',JSON.stringify(mail),{flag:'wx',mode:0o600});
      },transport);
    }
  };
}
