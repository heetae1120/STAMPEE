import {Privacy} from '../compliance/Privacy';
import {policyUrl,type Doc} from '../compliance/Common';
import {useState,useEffect,type ReactNode} from 'react';
import {api,type Actor} from '../phase02/model';
import {Island} from '../art/Island';
import {Mascot} from '../art/Mascot';
import {Layout} from '../components/Layout';
import {useLocation} from '../router';

type User=Actor&{requiredPolicies:Doc[];ready:boolean;mfa:boolean;enrolled:boolean;manage:boolean;verification:string;owner:boolean};
type Status={signupEnabled:boolean;sandbox:boolean;docs:Doc[];user:User|null;providers:string[];pending?:string;policy:string};
type Fields=Record<string,string>;
type Result={url?:string;role?:string;ready?:boolean;seed?:string;status?:string};
type AccountData={email:string;notifications:boolean;current:string;sessions:{id:string;touched_at:string;expires_at:string}[];
  teams:{id:string;name:string;state:string}[];social:{provider:string}[];
  history:{policy:string;version:string;accepted:boolean;recorded_at:string}[]};
const channel=typeof BroadcastChannel==='undefined'?null:new BroadcastChannel('stampy-session');
function clearMarkers(){
  try{
    for(const k of Object.keys(sessionStorage))if(k.startsWith('stampy.local.grantSeen.'))sessionStorage.removeItem(k);
  }catch{ /* private browsing */ }
}
channel?.addEventListener('message',()=>{clearMarkers();location.reload()});
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
function go(path:string){
  clearMarkers();
  channel?.postMessage('refresh');
  location.replace(path);
}
function home(role?:string){return role==='business'?'/business':role==='admin'?'/admin':'/my'}
function destination(role?:string){
  const next=new URLSearchParams(location.search).get('next');
  if(next&&/^\/(my|experiences|rewards|business|admin|account)([/?]|$)/.test(next)&&!next.includes('\\')){
    const url=new URL(next,location.origin);
    if(url.origin===location.origin&&!url.pathname.startsWith('//'))return url.href;
  }
  return home(role);
}
function useData<T>(path:string){
  const [state,set]=useState<{value?:T;error?:string}>({});
  useEffect(()=>{
    const abort=new AbortController();
    const read=()=>api<T>('/auth/'+path,undefined,'GET',abort.signal);
    // Only a lost initial session read is replayable. Never retry a POST, a
    // rejected credential or a navigation that already unmounted the gate.
    read().catch(async error=>{
      if(path!=='status'||!(error instanceof TypeError)||abort.signal.aborted)throw error;
      await new Promise(resolve=>setTimeout(resolve,200));
      if(abort.signal.aborted)throw error;
      return read();
    }).then(value=>{if(!abort.signal.aborted)set({value})},()=>{
      if(!abort.signal.aborted)set({error:'연결을 확인하고 다시 시도해 주세요.'});
    });
    return ()=>abort.abort();
  },[path]);
  return state;
}
function Form({action,label,children,extra,done}:{action:string;label:string;children?:ReactNode;extra?:object;done?:(v:Result,b:Fields)=>void}){
  const [busy,set]=useState(false),[error,fail]=useState('');
  return <form data-action={action} aria-busy={busy} onSubmit={async e=>{
    e.preventDefault();
    if(busy)return;
    const b=Object.fromEntries(new FormData(e.currentTarget)) as Fields;
    set(true);fail('');
    try{
      const data=await api<Result>('/auth/'+action,{...b,...extra,categories:b.interest?[b.interest]:[],
        ...Object.fromEntries(['service','privacy','marketing','notifications','social'].map(k=>[k,b[k]==='on']))});
      if(data.url)location.assign(data.url);
      else if(done)done(data,b);
      else go('/account');
    }catch(ex){fail(ex instanceof Error?ex.message:'요청을 확인해 주세요.')}
    finally{set(false)}
  }}>
    {children}
    {error&&<p role="alert">{error}</p>}
    <button disabled={busy} className="btn btn-primary" type="submit">{busy?'처리 중…':label}</button>
  </form>;
}
function Email(){return <label>이메일<input name="email" type="email" autoComplete="email" required maxLength={254}/></label>}
function Password({current=false,create=false}:{current?:boolean;create?:boolean}){
  const [show,toggle]=useState(false);
  return <>
    <label>{current?'현재 비밀번호':create?'새 비밀번호':'비밀번호'}
      <span className="auth-row"><input name={current?'current':'password'} autoComplete={create?'new-password':'current-password'}
        minLength={create?12:undefined} type={show?'text':'password'} required/>
        <button type="button" className="btn btn-sm" onClick={()=>toggle(!show)}>{show?'숨기기':'보기'}</button></span>
    </label>
    {create&&<><small>12자 이상, UTF-8 기준 최대 72바이트까지 입력해 주세요.</small>
      <label>비밀번호 확인<input name="confirm" type={show?'text':'password'} autoComplete="new-password" required/></label></>}
  </>;
}
function Nickname(){return <label>표시 이름<input name="nickname" autoComplete="nickname" maxLength={40} required/></label>}
function Exit(){return <Form action="logout" label="로그아웃" done={()=>go('/login')}/>}
function Social({st,account}:{st:Status;account?:AccountData}){
  return <div className="auth-social">{['kakao','naver'].map(provider=>{
    const title=provider==='kakao'?'카카오':'네이버';
    const linked=account?.social.some(p=>p.provider===provider);
    if(!linked&&!st.providers.includes(provider))return <button type="button" className="btn" key={provider} disabled>{title} · 설정 대기</button>;
    return <Form key={provider} action={linked?'unlink':'social'} label={title+(linked?' 연결 해제':account?' 연결 확인':'로 로그인')}
      extra={{provider,link:!!account}} done={()=>go('/login')}>{account&&<Password current={linked}/>}</Form>;
  })}</div>;
}
function Signup({st}:{st:Status}){
  const [sent,set]=useState(''),[business,choose]=useState(false);
  if(!st.signupEnabled)return <><h1>가입 준비 중</h1><p>공개 가입 절차를 검토하고 있어요. 기존 회원은 로그인할 수 있어요.</p><a href="/login">로그인</a></>;
  if(sent)return <><h1>이메일을 확인해 주세요</h1><p>30분 안에 인증 링크를 열고 가입 비밀번호를 입력하면 가입이 완료돼요.</p>
    <Form action="resend" label="인증 메일 다시 받기" extra={{email:sent}} done={()=>go('/login?sent=1')}/></>;
  return <>
    <h1>함께 시작해요</h1>
    <Form action="signup" label="무료 가입하기" extra={{version:st.policy}} done={(_,b)=>set(b.email)}>
      <fieldset><legend>회원 유형 선택</legend>
        <label><input type="radio" name="role" value="reviewer" defaultChecked onChange={()=>choose(false)}/>리뷰어</label>
        <label><input type="radio" name="role" value="business" onChange={()=>choose(true)}/>브랜드</label>
        <p>{business?'브랜드와 매장을 등록하고 캠페인 초안을 만드세요. 사업자 인증 후 모집 건별 과금 예정입니다.':'무료 체험단에 신청하고 리뷰 미션으로 스탬프와 스티커를 모아 리워드를 교환하세요.'}</p>
      </fieldset>
      {st.pending&&<><label><input name="social" type="checkbox" required/>{st.pending} 계정 연결 동의</label><p>별도 이메일 인증이 필요해요. 기존 회원은 로그인 후 계정 설정에서 연결하세요.</p></>}
      <Email/><Password create/>
      {st.sandbox&&<p>개발용 정책 초안 · 가상 정보만 입력하세요.</p>}
      {st.docs.map(p=><details key={p.policy}><summary>{p.title} · {p.version}</summary><p>{p.body}</p><a href={policyUrl(p.policy,p.version)} target="_blank" rel="noopener">전문 보기</a></details>)}
      <label><input type="checkbox" name="service" required/>[필수] {st.sandbox?'테스트 ':''}서비스 이용약관</label>
      <label><input type="checkbox" name="privacy" required/>[필수] 개인정보 수집·이용 동의</label>
      <label><input type="checkbox" name="marketing"/>[선택] 마케팅 소식 받기</label>
    </Form>
  </>;
}
function Login({st,admin}:{st:Status;admin:boolean}){
  const {query}=useLocation();
  const [sent,set]=useState(false);
  return <>
    <h1>{admin?'운영자 로그인':'다시 만나 반가워요!'}</h1>
    {admin&&<p>초대받은 계정과 인증 앱이 필요합니다.</p>}
    {query.has('withdraw')&&<p role="status">{query.get('withdraw')==='WITHDRAWAL_PENDING'?'탈퇴 신청이 접수되었습니다. 미해결 업무를 검토합니다.':'탈퇴 처리가 완료되었습니다.'}</p>}
    {query.has('social')&&<p role="alert">소셜 인증에 실패했어요. 연결 상태를 확인해 주세요.</p>}
    {(sent||query.has('sent'))&&<p role="status">요청을 받았어요. 메일함을 확인해 주세요.</p>}
    {query.has('verified')&&<p role="status">인증을 마쳤어요. 로그인해 주세요.</p>}
    <Form action="login" label="로그인" extra={{admin}} done={data=>go(admin?'/admin-login'+location.search:data.ready?destination(data.role):'/onboarding'+location.search)}>
      <Email/><Password/>
    </Form>
    {!admin&&<>
      <div className="auth-row"><a href="/signup">무료 회원가입</a><a href="/forgot">비밀번호 찾기</a></div>
      <details><summary>인증 메일을 받지 못했어요</summary>
        <Form action="resend" label="인증 메일 다시 받기" done={()=>set(true)}><Email/></Form>
      </details>
      <Social st={st}/>
    </>}
  </>;
}
function Mfa({user}:{user:User}){
  const [seed,set]=useState('');
  return <>
    <h2>인증 앱 확인</h2>
    {!user.enrolled&&<>
      <p>인증 앱에 STAMPY를 추가하고 설정 키를 직접 입력하세요. 키는 안전하게 관리하세요.</p>
      {seed?<output>{seed}</output>:<Form action="mfa-enroll" label="설정 키 생성" done={d=>set(d.seed!)}/>}
    </>}
    <Form action="mfa" label="인증 코드 확인" done={()=>go(destination('admin'))}>
      <label>인증 코드<input name="code" required autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}"/></label>
    </Form>
  </>;
}
function Onboarding({user}:{user:User}){
  const business=user.role==='business';
  return <>
    <h1>{business?'브랜드 센터 준비':'탐험가 프로필'}</h1>
    <Form action="onboard" label={business?'조직 만들기':'탐험 시작하기'} done={()=>go(destination(user.role))}>
      <Nickname/>
      {business?<><label>조직 이름<input name="organization" maxLength={80} required/></label>
        <p>초대받은 담당자는 로그인한 상태로 초대 메일을 다시 여세요. 새 조직은 사업자 인증 대기로 시작합니다.</p></>:
        <><label>활동 지역 (선택)<input name="region" maxLength={80}/></label>
          <label>관심 분야 (선택)<select name="interest"><option value="">나중에 선택</option><option value="cafe">카페</option><option value="restaurant">맛집</option><option value="beauty">뷰티</option><option value="culture">문화</option><option value="living">생활</option></select></label>
          <label>블로그 주소 (선택) · 직접 등록, 인증 전<input name="url" type="url" placeholder="https://"/></label></>}
    </Form>
    <Exit/>
  </>;
}
const fragment=new URLSearchParams(location.hash.slice(1));
if(location.pathname==='/confirm')history.replaceState(null,'','/confirm');
function Confirm({user}:{user:User|null}){
  const [kind,token]=Array.from(fragment)[0]??[];
  if(!token||!['verify','reset','change','team','admin'].includes(kind))return <p>메일의 링크를 다시 열어 주세요.</p>;
  const admin=kind==='admin',join=kind==='team',reset=kind==='reset';
  if((kind==='change'||join)&&!user)return <><p>해당 계정으로 로그인한 뒤 메일 링크를 다시 열어 주세요.</p><a href="/signup">회원가입</a></>;
  return <><h1>{admin?'운영자 초대':join?'조직 초대':reset?'비밀번호 재설정':'이메일 인증'}</h1>
    <Form action={admin?'admin-accept':join?'join':kind} label={join?'초대 수락':'확인'} extra={{token}}
      done={()=>go(admin?'/admin-login':join?'/business':'/login?verified=1')}>
      {(kind==='verify'||reset)&&<Email/>}
      {(admin||join)&&<Nickname/>}
      {!join&&<Password create={admin||reset} current={kind==='change'}/>}
    </Form></>;
}
function Withdrawal(){
  const {value,error}=useData<Record<string,boolean|number>>('impact');
  const names:Fields={activity:'진행 중 활동',stamps:'보유 스탬프',ownership:'조직 소유',support:'미해결 문의',rewards:'교환 신청',dispute:'분쟁'};
  return <details><summary>회원 탈퇴</summary>
    <p>신청 즉시 모든 기기에서 로그아웃됩니다. 처리할 업무나 잔액이 있으면 검토 대기로 전환됩니다. 원장과 운영 기록은 보존됩니다.</p>
    {value?<><p>{Object.entries(value).filter(([,v])=>v).map(([k,v])=>names[k]+(k==='stamps'?' '+v:'')).join(' · ')||'검토할 활동 없음'}</p>
      <Form action="withdraw" label="탈퇴 신청" extra={{confirm:true}} done={r=>go('/login?withdraw='+r.status)}>
        <Password current/><label><input type="checkbox" required/>탈퇴 영향을 확인했습니다.</label>
      </Form></>:error}
  </details>;
}
function Account({st,user}:{st:Status;user:User}){
  const {value:a,error}=useData<AccountData>('account');
  const [sent,set]=useState(false);
  if(!a)return <p>{error||'계정 확인 중…'}</p>;
  const admin=user.role==='admin';
  const sentMail=()=>set(true);
  return <>
    <h1>계정 설정</h1>
    <p>{user.nickname} · {a.email}</p>
    <a href={home(user.role)}>내 서비스로 돌아가기</a>
    {user.role==='reviewer'&&<a href="/my/profile">프로필 관리</a>}
    <Exit/>
    {sent&&<p role="status">메일함에서 초대 또는 인증 링크를 확인하세요.</p>}
    {admin&&<Mfa user={user}/>}
    {user.manage&&<details><summary>운영자 초대 및 계정 정지</summary>
      <Form action="admin-invite" label="운영자 초대" done={sentMail}>
        <Email/><label>역할<select name="role">{['OPERATIONS_MANAGER','CAMPAIGN_MANAGER','REVIEW_MANAGER','REWARD_MANAGER','SUPPORT_MANAGER','CONTENT_MANAGER','ANALYST','SUPER_ADMIN'].map(v=><option key={v}>{v}</option>)}</select></label>
      </Form>
      <Form action="suspend" label="계정 정지"><label>계정 ID<input name="id" required/></label><label>정지 사유<input name="reason" required/></label></Form>
    </details>}
    {user.role==='business'&&<details open><summary>소속 조직</summary><a href="/business/settings">조직 설정</a>
      {a.teams.map(t=><Form key={t.id} action="switch" label={t.name+' · '+(t.state==='verified'?'인증 완료':'인증 대기')+' · 전환'} extra={{organization:t.id}}/>)}
      {user.owner&&<Form action="team" label="팀원 초대" done={sentMail}><Email/></Form>}
    </details>}
    <details><summary>로그인 기기와 세션</summary>
      {a.sessions.map(s=><Form key={s.id} action="revoke" label="세션 종료" extra={{id:s.id}}>
        <p>{s.id===a.current?'현재 기기':'다른 기기'} · 마지막 사용 {new Date(s.touched_at).toLocaleString('ko-KR')}</p>
      </Form>)}
      <Form action="logout-all" label="모든 기기 로그아웃" done={()=>go('/login')}/>
    </details>
    <details><summary>비밀번호 변경</summary>
      <Form action="password" label="변경 후 다시 로그인" done={()=>go(admin?'/admin-login':'/login')}><Password current/><Password create/></Form>
    </details>
    {!admin&&<>
      <details><summary>이메일 변경</summary><Form action="email" label="새 주소 인증" done={sentMail}><Email/><Password current/></Form></details>
      <details><summary>소셜 계정 연결</summary><Social st={st} account={a}/></details>
      <details><summary>알림과 동의 내역</summary>
        <a href={policyUrl('marketing')}>마케팅 수신 기준 확인</a>
        <Form action="preferences" label="설정 저장">
          <label><input type="checkbox" name="notifications" defaultChecked={a.notifications}/>활동 알림</label>
          <label><input type="checkbox" name="marketing" defaultChecked={a.history.find(r=>r.policy==='marketing')?.accepted}/>마케팅 수신</label>
        </Form>
        {a.history.map((h,i)=><p key={i}>{({service:'서비스',privacy:'개인정보',marketing:'마케팅'} as Fields)[h.policy]??h.policy} · <a href={policyUrl(h.policy,h.version)}>{h.version}</a> · {h.accepted?'동의':'미동의 또는 철회'} · {new Date(h.recorded_at).toLocaleDateString('ko-KR')}</p>)}
      </details>
      <Privacy/><Withdrawal/>
    </>}
  </>;
}
function AccountRights(){
 const {value:a,error}=useData<AccountData>('account');
 if(!a)return <p>{error||'계정 확인 중…'}</p>;
 return <>
  <p>{a.email}</p>
  {a.history.map((e,i)=><p key={i}><a href={policyUrl(e.policy,e.version)}>{e.policy} · {e.version}</a> · {e.accepted?'동의':'미동의 또는 철회'}</p>)}
  <Form action="preferences" label="마케팅 수신 거부">{a.notifications&&<input type="hidden" name="notifications" value="on"/>}</Form>
 </>;
}
function Screen({path,st}:{path:string;st:Status}){
  const user=st.user,admin=path==='/admin-login';
  if(path==='/confirm')return <Confirm user={user}/>;
  if(user){
    if(user.role==='admin'&&!user.mfa)return <><Mfa user={user}/><Exit/></>;
    if(user.requiredPolicies.length&&path==='/account'&&user.ready)return <>
      <h1>계정 및 개인정보 관리</h1><AccountRights/><Privacy/><Withdrawal/><a href={home(user.role)}>개정 정책 확인</a><Exit/>
    </>;
    if(user.requiredPolicies.length)return <><h1>개정 정책 확인</h1>
      <Form action="reconsent" label="동의하고 계속" extra={{accepted:true,versions:Object.fromEntries(user.requiredPolicies.map(p=>[p.policy,p.version]))}} done={()=>go(home(user.role))}>
       {user.requiredPolicies.map(p=><section key={p.policy}><h2>{p.title}</h2><p>{p.effective_on} 시행</p><p className="policy-copy">{p.body}</p>
       <label><input type="checkbox" required name={'consent-'+p.policy}/>[필수] {p.title} · {p.version} 동의</label></section>)}
      </Form>{user.ready&&<a href="/account">동의하지 않고 개인정보 관리 또는 탈퇴</a>}<Exit/></>;
    if(!user.ready)return <Onboarding user={user}/>;
    if(path==='/account')return <Account st={st} user={user}/>;
    return <><p>현재 계정으로 이용할 수 있는 서비스를 확인하세요.</p><a href={home(user.role)}>내 서비스</a><a href="/account">계정 설정</a><Exit/></>;
  }
  if(path==='/signup')return <Signup st={st}/>;
  if(path==='/forgot')return <><h1>비밀번호 찾기</h1><Form action="forgot" label="재설정 메일 받기" done={()=>go('/login?sent=1')}><Email/></Form></>;
  return <Login st={st} admin={admin}/>;
}

export default function Gate({children}:{children:ReactNode}){
  const {path,full}=useLocation();
  const {value:st,error}=useData<Status>('status');
  const required=/^\/(my|business|checkout|admin|rewards|onboarding|account)(\/|$)/.test(path);
  const special=/^\/(signup|forgot|login|admin-login|confirm|account|onboarding)$/.test(path);
  useEffect(()=>{
    if(!st)return;
    const check=()=>{
      if(document.visibilityState!=='visible')return;
      api<Status>('/auth/status').then(({user})=>{
        if(user?.id!==st.user?.id||user?.organization_id!==st.user?.organization_id||user?.mfa!==st.user?.mfa||
          user?.verification!==st.user?.verification||JSON.stringify(user?.requiredPolicies)!==JSON.stringify(st.user?.requiredPolicies)){
          clearMarkers();location.reload();
        }
      }).catch(()=>{if(required)location.reload()});
    };
    document.addEventListener('visibilitychange',check);
    if(!st.user&&required)location.replace((path.startsWith('/admin')?'/admin-login':'/login')+'?next='+encodeURIComponent(path.startsWith('/checkout/')?'/business/orders':full));
    return ()=>document.removeEventListener('visibilitychange',check);
  },[st,required,full,path]);
  if(!required&&!special)return children;
  if(!st||required&&!st.user)return <p role="status" className="auth-box">{error||'로그인 상태 확인 중…'}</p>;
  const u=st.user;
  if(!special&&u?.ready&&!u.requiredPolicies.length&&(((path.startsWith('/business')||path.startsWith('/checkout/'))&&u.role==='business')||(path.startsWith('/admin')&&u.role==='admin'&&u.mfa)||
      (/^\/(my|rewards)/.test(path)&&u.role==='reviewer')))return children;
  const cover=!u && (path==='/signup'||path==='/login');
  return <Layout><div className={cover?'atlas-account':undefined}>
    {cover&&<aside className="atlas-jacket" aria-hidden="true">
      <b>취향을 따라<br/>동네 한 바퀴.</b>
      <Island cat={path==='/signup'?'living':'food'} size={360}/>
      <Mascot pose="flag" size={80}/>
    </aside>}
    <section className="auth-box card">
      {!cover&&!path.startsWith('/admin')&&u?.role!=='admin'&&<Mascot pose="joy" size={80}/>}
      <Screen path={path} st={st}/>
      {!u&&path!=='/login'&&<a href="/login">회원 로그인</a>}
    </section>
  </div></Layout>;
}
