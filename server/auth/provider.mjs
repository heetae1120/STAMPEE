import {decodeJwt} from 'jose';
import {AuthClient} from '@supabase/auth-js';
import {randomUUID} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import {requireThat} from '../validation.mjs';
import {adapters} from '../providers.mjs';

export const deny=()=>requireThat(false,'이메일과 비밀번호 또는 계정 상태를 확인해 주세요.',401,'CREDENTIALS');
export function identityProvider(c,e){
  const local=!c.hosted && c.mode==='test';
  const url=local?e.SUPABASE_AUTH_URL:e.SUPABASE_URL+'/auth/v1';
  if(c.selected.AUTH!=='supabase'||!e.SUPABASE_SERVER_SECRET_KEY||!e.SUPABASE_PUBLISHABLE_KEY||
    !(local ? url==='http://127.0.0.1:59999' && c.selected.EMAIL==='outbox' :
      c.hosted && c.mode==='staging' && /^https:\/\/[a-z0-9-]+\.supabase\.co\/auth\/v1$/.test(url) &&
      c.selected.EMAIL==='resend' && e.RESEND_API_KEY && e.EMAIL_FROM && e.AUTH_SEND_ENABLED==='true'))
    throw Error('Auth configuration incomplete or policies pending');
  const client=key=>new AuthClient({url,headers:{apikey:key,Authorization:'Bearer '+key},
    autoRefreshToken:false,persistSession:false,detectSessionInUrl:false,
    fetch:async(input,init)=>{
      try{return await fetch(input,{...init,signal:AbortSignal.timeout(8000),redirect:'error'})}
      catch{return Response.json({message:'Unavailable'},{status:503})}
    }});
  const admin=client(e.SUPABASE_SERVER_SECRET_KEY).admin;
  const fail=()=>requireThat(false,'인증 요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요.',503,'IDENTITY');
  const {email}=adapters(c);
  return {
    async create(address,password,confirmed=false){
      const {data,error}=await admin.createUser({email:address,password,email_confirm:confirmed});
      if(error||!data.user?.id)fail();
      return data.user.id;
    },
    async update(member,attributes){
      const {data,error}=await admin.updateUserById(member.auth_subject,attributes);
      if(error||data.user?.id!==member.auth_subject||data.user.email!==(attributes.email??member.email)||!data.user.email_confirmed_at)fail();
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
      if(local && mail.accountId && ['reset','verify'].includes(mail.template))
        await email.send(tx,mail,randomUUID());
    },
    async deliver(mail){
      if(local){
        await mkdir('.stampy-local/inbox',{recursive:true,mode:0o700});
        await writeFile('.stampy-local/inbox/'+randomUUID()+'.json',JSON.stringify(mail),{flag:'wx',mode:0o600});
        return;
      }
      const subject={verify:'이메일 인증',reset:'비밀번호 재설정',change:'이메일 변경',team:'조직 초대',admin:'운영자 초대'}[mail.template];
      const response=await fetch('https://api.resend.com/emails',{method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
        headers:{Authorization:'Bearer '+e.RESEND_API_KEY,'Content-Type':'application/json'},
        body:JSON.stringify({from:e.EMAIL_FROM,to:[mail.to],subject:'[STAMPY] '+subject,
          text:subject+'을 진행하려면 아래 주소를 열어 주세요. 요청하지 않았다면 무시하세요.\n'+mail.link})});
      if(!response.ok)fail();
    }
  };
}

