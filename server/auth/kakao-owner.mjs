import {authorized} from '../activation.mjs';
import {audit} from '../records.mjs';
import {forbidden,recent,oneRow} from './security.mjs';

// This flag permits only the diagnostic on the pinned private staging app.
// It cannot grant membership, sign-in, account linking or production access.
export function ownerCheckEnabled(c,e){
  const id=e.KAKAO_CLIENT_ID,secret=e.KAKAO_CLIENT_SECRET;
  return c.mode==='staging'&&c.hosted&&e.KAKAO_ADMIN_TEST==='true'&&
    c.selected?.PAYMENT==='disabled'&&e.PUBLIC_SIGNUP_ENABLED!=='true'&&
    authorized(c,'identity')&&!authorized(c,'signup')&&!authorized(c,'social')&&
    /^[A-Za-z0-9_-]{16,128}$/.test(id||'')&&!!secret?.trim()&&secret.trim()===secret&&id!==secret;
}

export function ownerTrialEnabled(c,e){
  return ownerCheckEnabled(c,e)&&e.KAKAO_OWNER_SIGNUP==='true'&&
    e.PUBLIC_SIGNUP_ENABLED==='false'&&e.PAYMENT_ENABLED==='false';
}

export function kakaoOwner(sec,redirect,start,verify){
  const eligible=s=>!!redirect&&s?.role==='admin'&&s.mfa_at&&s.onboarded_at&&
    !s.pending?.length&&s.adminRoles.includes('SUPER_ADMIN')&&s.permissions.includes('admin.permission.manage');
  const requireOwner=s=>{forbidden(eligible(s));recent(s)};
  const context=s=>'kakao-test-result:'+s.sid;
  function status(req,s){
    if(!eligible(s))return;
    const empty={result:null,cleanupFailed:false,recent:!!s.recent};
    const value=sec.read(req,'kakao_result');
    if(!value||!s.recent)return empty;
    try{
      const {result,cleanupFailed,expires}=JSON.parse(sec.decrypt(context(s),value));
      if(expires>Date.now()&&['success','cancelled','error'].includes(result))
        return {...empty,result,cleanupFailed:cleanupFailed===true};
    }catch{ /* Expired browser state or a rotated session. */ }
    return empty;
  }
  async function begin(tx,res,s){
    requireOwner(s);
    await tx.query("DELETE FROM oauth_flows WHERE session_id=$1 AND provider='kakao_test'",[s.sid]);
    sec.set(res,'kakao_result');
    return start(tx,res,s);
  }
  async function callback(db,req,res,url){
    const location='/account#kakao-test';
    const report={result:'error',cleanupFailed:false};
    try{
      forbidden(redirect&&url.origin+url.pathname===redirect&&url.searchParams.getAll('state').length===1);
      const state=url.searchParams.get('state');
      forbidden(state?.startsWith('kt.'));
      const flow=await db.transaction(async tx=>{
        const s=await sec.load(tx,req);
        requireOwner(s);
        return oneRow(tx,`DELETE FROM oauth_flows WHERE provider='kakao_test' AND digest=$1
          AND browser=$2 AND session_id=$3 AND verifier IS NOT NULL AND subject IS NULL
          AND expires_at>now() RETURNING session_id,verifier`,
        [sec.digest(state),sec.digest(sec.read(req,'kakao_flow')),s.sid]);
      });
      forbidden(flow);
      // Consume before the network round trip, even on denial or token failure.
      sec.set(res,'kakao_flow');
      try{
        await verify(url,flow,report);
        report.result='success';
      }catch(error){
        if(error.code==='SOCIAL_CANCELLED')report.result='cancelled';
      }
      const owner=await db.transaction(async tx=>{
        const s=await sec.load(tx,req);
        requireOwner(s);
        forbidden(s.sid===flow.session_id);
        await audit(tx,s.account_id,null,'admin.kakao_test','kakao','카카오 연동 테스트',report);
        return s;
      });
      const receipt=sec.encrypt(context(owner),JSON.stringify({...report,expires:Date.now()+180000}));
      sec.set(res,'kakao_result',receipt,180);
    }catch{
      sec.set(res,'kakao_result');
    }
    res.writeHead(303,{location,'Cache-Control':'no-store','Referrer-Policy':'no-referrer'});
    res.end();
  }
  return {begin,callback,status,eligible,requireOwner};
}
