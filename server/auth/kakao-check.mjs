import * as oauth from 'oauth4webapi';
import {callbacks} from '../providers.mjs';
import {authorized} from '../activation.mjs';

// Optional, time-limited test on the reviewed private staging server only.
// No user session, OAuth flow row, client secret, redirect follow or token request.
export function checkWindow(c,e,now=Date.now()){
  const remaining=Number(e.KAKAO_CHECK_UNTIL_MS)-now;
  return remaining>0&&remaining<=600000&&c.mode==='staging'&&c.hosted&&
    c.selected?.PAYMENT==='disabled'&&authorized(c,'identity')&&
    e.PUBLIC_SIGNUP_ENABLED!=='true'&&!authorized(c,'social');
}

// Return only fixed categories. A redirect is not proof of a working token exchange.
export async function kakaoCheck(origin,id,request=fetch){
  if(!/^[a-zA-Z0-9_-]{16,128}$/.test(id||''))return 'client_id_format';
  try{
    const state=oauth.generateRandomState(),callback=origin+callbacks.kakao;
    const url=new URL('https://kauth.kakao.com/oauth/authorize');
    url.search=new URLSearchParams({response_type:'code',client_id:id,redirect_uri:callback,state,
      prompt:'none',code_challenge_method:'S256',
      code_challenge:await oauth.calculatePKCECodeChallenge(oauth.generateRandomCodeVerifier())});
    const res=await request(url,{redirect:'manual',credentials:'omit',signal:AbortSignal.timeout(6000)});
    if(res.status===302||res.status===303){
      await res.body?.cancel();
      const location=new URL(res.headers.get('location'));
      if(location.origin==='https://accounts.kakao.com')return 'account_redirect';
      const p=location.searchParams;
      if(location.origin+location.pathname!==callback||location.hash||location.username||location.password||
        p.getAll('state').length!==1||p.get('state')!==state||p.getAll('error').length!==1||
        ['code','id_token','access_token'].some(key=>p.has(key)))return 'unexpected_redirect';
      return ['login_required','consent_required','interaction_required'].includes(p.get('error'))
        ?'callback_confirmed':'provider_error';
    }
    const body=await res.text();
    if(/\bKOE004\b/.test(body))return 'login_disabled';
    if(/\bKOE006\b/.test(body))return 'callback_mismatch';
    if(/\bKOE101\b/.test(body))return 'check_app_key';
    return 'inconclusive';
  }catch{return 'unavailable'}
}
