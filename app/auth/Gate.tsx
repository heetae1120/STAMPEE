import {practiceName,freeRecruitment} from './managed';
import {Privacy} from '../compliance/Privacy';
import {policyUrl,type Doc} from '../compliance/Common';
import {StateView} from '../components/system';
import {createContext,useContext,useId,useState,useEffect,useRef,type ReactNode} from 'react';
import {api,LocalError,type Actor} from '../phase02/model';
import {Island} from '../art/Island';
import {Mascot} from '../art/Mascot';
import {Layout} from '../components/Layout';
import {Link,useLocation} from '../router';
import {SignupMark} from '../art/SignupMark';
import {AuthNav,signupRole} from './navigation';
import {TrialBoard} from './TrialBoard';

type User=Actor&{requiredPolicies:Doc[];ready:boolean;mfa:boolean;enrolled:boolean;manage:boolean;verification:string;owner:boolean;
  socialOnly?:boolean;recentSocialAuth?:boolean};
type KakaoTest={recent:boolean;result:'success'|'cancelled'|'error'|null;cleanupFailed:boolean};
type KakaoTrial={recent:boolean;pending:boolean;version:string;existing:('business'|'reviewer')[];docs:Doc[];existingOnly?:boolean};
type Status={resumeSignup?:boolean;privateBeta?:boolean;betaEvidence?:boolean;localBeta?:boolean;signupEnabled:boolean;socialSignupEnabled?:boolean;inviteRequired?:boolean;sandbox:boolean;docs:Doc[];user:User|null;providers:string[];pending?:string;policy:string;kakaoTest?:KakaoTest;
  trialEntry?:boolean;trialExistingOnly?:boolean;kakaoTrial?:KakaoTrial;trialMember?:boolean;trialCampaigns?:boolean};
const trialStart='/account#kakao-signup';
const trialLogin='/admin-login?next='+encodeURIComponent(trialStart);
const trialChoice='/signup?trial=kakao';
const brandCampaign='/business/campaigns/new';
const premierReview='/admin/premier';
const premierLogin='/admin-login?next='+encodeURIComponent(premierReview);
const brandEntry=(path:string,query:URLSearchParams)=>path===brandCampaign&&query.get('entry')==='member';
type Fields=Record<string,string>;
type Result={url?:string;role?:string;ready?:boolean;seed?:string;status?:string};
type AccountData={channel:string;brand?:Fields;email:string|null;notifications:boolean;current:string;sessions:{id:string;login_provider?:string;touched_at:string;expires_at:string}[];
  teams:{id:string;name:string;state:string}[];social:{provider:string}[];
  history:{policy:string;version:string;accepted:boolean;recorded_at:string}[]};
const members=!!document.querySelector('meta[name="stampy-members"]');
const lab=document.querySelector<HTMLMetaElement>('meta[name="stampy-journey"]');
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
  // A fragment-only navigation does not reload the account's old MFA state.
  const target=new URL(path,location.href);
  if(target.origin===location.origin&&target.pathname===location.pathname&&target.search===location.search&&target.hash){
    history.replaceState(null,'',target.href);
    location.reload();
    return;
  }
  location.replace(path);
}
function home(role?:string){return role==='business'?'/business':role==='admin'?'/admin':'/my'}
function destination(role?:string){
  const next=new URLSearchParams(location.search).get('next');
  if(next?.startsWith('/')&&!next.startsWith('//')&&!next.includes('\\')){
    const url=new URL(next,location.origin);
    const section=url.pathname.split('/')[1];
    const allowed=role==='business'?['business','account']:
      role==='admin'?['admin','account']:['my','rewards','account','experiences','explore'];
    if(url.origin===location.origin&&allowed.includes(section))return url.href;
  }
  return home(role);
}
function useData<T>(path:string){
  const [state,set]=useState<{value?:T;error?:string}>({});
  const [attempt,refresh]=useState(0);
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
  },[path,attempt]);
  function retry(){set({});refresh(n=>n+1)}
  return {...state,retry};
}
function ReadState({error,retry,label}:{error?:string;retry:()=>void;label:string}){
  if(!error)return <p role="status">{label} 확인 중…</p>;
  return <StateView kind="error" compact title={label+' 정보를 불러오지 못했어요.'}
    actions={<button type="button" className="btn btn-primary" onClick={retry}>다시 시도</button>}>{error}</StateView>;
}
const ConfirmError=createContext(false);
function Form({action,label,children,extra,done,disabled,secondary=false}:{disabled?:boolean;secondary?:boolean;action:string;label:ReactNode;children?:ReactNode;extra?:object;done?:(v:Result,b:Fields)=>void}){
  const [busy,set]=useState(false),[error,fail]=useState(''),[code,reason]=useState('');
  const [mismatch,mark]=useState(false);
  return <form data-action={action} onInput={e=>{
    if(action==='signup'){
      const all=e.currentTarget.querySelector<HTMLInputElement>('[data-agree-all]');
      if(all&&all!==e.target)all.checked=!e.currentTarget.querySelector('input[type=checkbox][name]:not(:checked)');
    }
    if(mismatch&&['password','confirm'].includes((e.target as HTMLInputElement).name))mark(false);
  }} aria-busy={busy} onSubmit={async e=>{
    e.preventDefault();
    if(busy||disabled)return;
    const b=Object.fromEntries(new FormData(e.currentTarget)) as Fields;
    reason('');
    const invalid=!!(b.password&&b.confirm&&b.password!==b.confirm);
    mark(invalid);
    if(invalid){
      fail('');
      (e.currentTarget.elements.namedItem('confirm') as HTMLInputElement).focus();
      return;
    }
    if(b.email)b.email=b.email.trim().toLowerCase();
    set(true);fail('');
    try{
      const data=await api<Result>('/auth/'+action,{...b,...extra,categories:b.interest?[b.interest]:[],
        ...Object.fromEntries(['service','privacy','marketing','notifications','social'].map(k=>[k,b[k]==='on']))});
      if(data.url)location.assign(data.url);
      else if(done)done(data,b);
      else go('/account');
    }catch(ex){
      if(ex instanceof LocalError){fail(ex.message);reason(ex.code||'')}
      else fail(action.startsWith('kakao-')?'연결이 끊겼어요. 페이지를 새로고침해 진행 상태를 확인해 주세요.':'연결이 끊겼어요. 메일함과 처리 상태를 확인한 뒤 다시 시도해 주세요.');
    }
    finally{set(false)}
  }}>
    <ConfirmError.Provider value={mismatch}>{children}</ConfirmError.Provider>
    {error&&<p role="alert">{error}</p>}
    {code==='CONSENT'&&(action==='signup'||action==='reconsent')&&
      <button type="button" className="btn" data-refresh-policies onClick={event=>{
        event.currentTarget.form?.reset();
        location.reload();
      }}>최신 약관 다시 불러오기</button>}
    {code==='PROFILE_CHANGED'&&<a href="/account">최신 정보 다시 불러오기</a>}
    {['kakao-trial','kakao-enroll','kakao-trial-cancel'].includes(action)&&error&&
      <a href={trialStart} onClick={event=>{event.preventDefault();go(trialStart)}}>인증 상태 확인하고 다시 시작하기</a>}
    {code==='BETA_REQUIRED'&&<a href="/login?resend=1">이미 신청했다면 이메일 인증 이어가기</a>}
    {action==='social'&&busy&&<span role="status">인증 화면을 여는 중이에요.</span>}
    {action==='signup'&&code==='FORBIDDEN'&&<a href="/login">인증 시간이나 참여 코드를 확인하고 다시 로그인하기</a>}
    {['DUPLICATE','VERIFY_EMAIL','DELIVERY','LINK'].includes(code)&&
      (action==='verify'||action==='signup'||action==='login'?<a href="/login?resend=1">이메일 인증 다시 요청하기</a>:
      action==='reset'?<a href="/forgot">새 재설정 링크 받기</a>:null)}
    <button disabled={busy||disabled} className={secondary?'btn':'btn btn-primary'} type="submit">{busy&&typeof label==='string'?'처리 중…':label}</button>
  </form>;
}
function Email(){return <label>이메일<input name="email" type="email" autoComplete="email" required maxLength={254}/></label>}
function Password({current=false,create=false}:{current?:boolean;create?:boolean}){
  const [show,toggle]=useState(false);
  const id=useId(),mismatch=useContext(ConfirmError);
  const label=current?'현재 비밀번호':create?'새 비밀번호':'비밀번호';
  return <>
    <div className="auth-password">
      <label htmlFor={id}>{label}</label>
      <span className="auth-row"><input id={id} name={current?'current':'password'} autoComplete={create?'new-password':'current-password'}
        aria-describedby={create?id+'-hint':undefined} minLength={create?12:undefined} type={show?'text':'password'} required/>
        <button type="button" className="btn btn-sm" aria-label={label+(show?' 숨기기':' 보기')} onClick={()=>toggle(!show)}>{show?'숨기기':'보기'}</button></span>
    </div>
    {create&&<><small id={id+'-hint'}>12자 이상, UTF-8 기준 최대 72바이트까지 입력해 주세요.</small>
      <label>비밀번호 확인<input name="confirm" type={show?'text':'password'} autoComplete="new-password" required
        aria-invalid={mismatch||undefined} aria-describedby={mismatch?id+'-error':undefined}/></label>
      {mismatch&&<p role="alert" id={id+'-error'}>비밀번호 확인이 일치하지 않아요.</p>}</>}
  </>;
}
function Nickname({label='표시 이름'}:{label?:string}){return <label>{label}<input name="nickname" autoComplete="nickname" maxLength={40} required/></label>}
function Exit(){return <Form action="logout" label="로그아웃" done={()=>go('/login')}/>}
const providerNames:Fields={kakao:'카카오',naver:'네이버'};
function SocialResult(){
  const {query}=useLocation();
  const result=query.get('social');
  if(result==='cancelled')return <p role="status" className="social-notice">인증을 취소했어요. 원할 때 다시 시도할 수 있어요.</p>;
  if(result==='error')return <p role="alert">소셜 인증을 마치지 못했어요. 처음에 사용한 브라우저에서 다시 시도해 주세요.</p>;
  return null;
}
function Social({st,account,signup=false}:{st:Status;account?:AccountData;signup?:boolean}){
  return <div className="auth-social">
    {lab&&st.providers.length>0&&<p>실습용 가상 계정으로 진행해요. 실제 계정 정보는 입력하지 마세요.</p>}
    {Object.entries(providerNames).map(([provider,title])=>{
    const linked=account?.social.some(p=>p.provider===provider);
    if(!linked&&!st.providers.includes(provider))return !st.sandbox||signup?null:<button type="button" className="btn" key={provider} disabled>{title} · 설정 대기</button>;
    const label=provider==='kakao'&&!account
      ?<img className="kakao-login" src="/assets/auth/kakao-login.svg" width="224" height="46" alt="카카오 로그인"/>
      :!account?<span className="naver-login"><i aria-hidden="true"/>네이버로 시작하기</span>
      :title+(linked?' 연결 해제':' 연결하기');
    const socialOnly=account&&!!st.user?.socialOnly;
    const last=linked&&socialOnly&&!account.social.some(i=>i.provider!==provider&&st.providers.includes(i.provider));
    return <div key={provider} data-provider={provider}>
      {account&&<p>{title} · {linked?'연결됨':'연결 안 됨'}</p>}
      {last?<p>다른 로그인 수단을 먼저 연결하세요.</p>:socialOnly&&!st.user?.recentSocialAuth?
        <a href="#social-security">연결 변경 전 본인 확인</a>:
        <Form secondary action={linked?'unlink':'social'} label={label}
          extra={{provider,link:!!account}} done={()=>go('/login')}>
          {account&&!socialOnly&&<Password current={linked}/>}
          {account&&<label><input type="checkbox" name="agreement" required/>{linked?'연결 해제와 모든 기기 로그아웃':'이 계정에 로그인 수단 추가'}에 동의합니다.</label>}
        </Form>}
    </div>;
  })}</div>;
}
function PendingSocial({provider}:{provider:string}){
  return <div className="social-pending">
    <p role="status">{providerNames[provider]} 인증을 마쳤어요. 인증 후 10분 안에 가입해 주세요.</p>
    <Form secondary action="social-cancel" label="다른 방법으로 가입" done={()=>go('/signup')}/>
  </div>;
}
function RoleChoices({trial,social}:{trial?:KakaoTrial;social?:boolean}){
  return <nav className="signup-options" aria-label="회원 유형 선택">
    {(['business','reviewer'] as const).map(type=>{
      const brand=type==='business';
      const returning=trial?.existing.includes(type);
      return <Link key={type} to={(trial?trialChoice+'&':'/signup?')+'role='+type}>
        <SignupMark business={brand}/>
        <span><b className="signup-title"><strong>{brand?'브랜드':'체험단'}</strong>{brand?'로':'으로'} {returning?'로그인':social?'시작하기':'가입'}</b>
          {social?(brand?'우리 브랜드에 어울리는 체험단을 모집해 보세요.':'다양한 브랜드를 경험하고 리뷰를 남겨보세요.'):brand?'체험단을 모집하고 신청자와 리뷰를 관리해요.':'마음에 드는 체험에 신청하고 리뷰를 남겨요.'}</span>
        <span aria-hidden="true">→</span>
      </Link>;
    })}
  </nav>;
}
function Signup({st,role}:{st:Status;role:ReturnType<typeof signupRole>}){
  const business=role==='business';
  const title=business?'브랜드':'체험단';
  const socialOnly=!!st.pending&&st.socialSignupEnabled===true;
  const [sent,set]=useState('');
  const [cooldown,tick]=useState(0);
  useEffect(()=>{
    if(!cooldown)return;
    const timer=setTimeout(()=>tick(v=>v-1),1000);
    return ()=>clearTimeout(timer);
  },[cooldown]);
  const heading=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{
    heading.current?.focus({preventScroll:true});
    if(sent)window.scrollTo(0,0);
  },[sent,role]);
  if(!st.signupEnabled)return <><h1>가입 준비 중</h1><p>공개 가입 절차를 검토하고 있어요. 기존 회원은 로그인할 수 있어요.</p></>;
  if(sent)return <>
    <p className="auth-progress">3 / 3 이메일 인증</p>
    <h1 ref={heading} tabIndex={-1}>이메일을 확인해 주세요</h1>
    <p role="status">{title} 가입을 위한 인증 링크를 {st.sandbox?'테스트 수신함에 저장했어요.':'보냈어요.'}</p>
    {(lab||members)&&<p>이 PC의 <code>.stampy-local/{members?'members':practiceName}/start.html</code> 파일을 새로고침하세요. 같은 브라우저 프로필에서 링크를 여세요.</p>}
    <p>30분 안에 링크를 열고 가입할 때 사용한 이메일과 비밀번호를 입력해 주세요. 로그인 후 {business?'담당자와 브랜드 정보를 등록하면 돼요.':'체험단 프로필을 만들 수 있어요.'}</p>
    {cooldown>0&&<p role="status">메일이 보이지 않으면 {lab||members?'수신함 파일을 새로고침하세요.':'스팸함을 확인해 주세요.'} {cooldown}초 후 다시 요청할 수 있어요.</p>}
    <Form disabled={!!cooldown} action="resend" label="인증 메일 다시 받기" extra={{email:sent}} done={()=>tick(60)}/>
  </>;
  if(!role)return <>
    <p className="auth-progress">1 / 3 · 회원 유형 선택</p>
    <h1 tabIndex={-1} ref={heading}>회원가입</h1>
    {st.resumeSignup&&<p className="notice">가입 신청을 마치셨나요? 받은 메일의 링크로 인증을 이어가세요.<a href="/login?resend=1">인증 메일 다시 요청하기</a></p>}
    {st.pending?<PendingSocial provider={st.pending}/>:st.providers.length>0&&<>
      <Social st={st} signup/>
      <div className="auth-divider">또는 이메일로 가입</div>
    </>}
    {st.localBeta&&<p className="notice">제한 가입 실습 중이에요. 관리자가 허용한 이메일과 회원 유형으로 진행해 주세요.</p>}
    <p className="signup-question">어떤 활동을 하고 싶으세요?</p>
    {st.privateBeta&&<p className="notice">비공개 베타는 초대받은 이메일과 일회용 코드가 필요해요. 초대받은 유형을 선택하세요.</p>}
    <RoleChoices social={socialOnly}/>
    <p>두 유형 모두 가입은 무료예요. {freeRecruitment?'모집과 신청에도 비용이 들지 않아요.':'체험단 신청도 무료이며 브랜드 모집은 건별 과금 예정이에요.'} {(members||lab)&&'이 실습에서는 비용이 들지 않아요.'}</p>
  </>;
  return <>
    <p className="auth-progress">{socialOnly?'유형 선택 완료 · 2 / 3 약관 동의 · 프로필 설정':'유형 선택 완료 · 2 / 3 계정 입력 · 이메일 인증'}</p>
    <div className="signup-heading">
      <h1 tabIndex={-1} ref={heading}>{title} 회원가입</h1>
      <Link to="/signup">유형 변경</Link>
    </div>
    <p className="signup-guide">{business
      ?freeRecruitment?'브랜드 가입과 모집은 무료예요. 사업자 인증과 운영자 검토를 거친 뒤 직접 공고를 공개할 수 있어요.':st.privateBeta?(lab?'가입은 무료예요. 사업자 인증과 모집 검수를 거쳐 0원 주문으로 모집할 수 있어요.':'가입은 무료예요. 모집 공개는 사업자 인증과 모집 검수, 시험 주문이 모두 승인된 경우에만 가능해요.'):(members||lab)?'브랜드 가입과 이 실습은 무료예요. 실제 모집은 건별 과금 예정이에요.':'브랜드 가입은 무료예요. 사업자 인증을 받은 후 모집 건별로 결제해요.'
      :'가입과 체험단 신청은 무료예요. 미션을 마치고 리뷰가 승인되면 스탬프와 스티커를 받아요.'}</p>
    {st.pending&&<PendingSocial provider={st.pending}/>}
    {st.localBeta&&<p className="notice">관리자가 허용한 @stampy.test 주소로 가입해 주세요. 가입 신청 후 이메일 인증이 필요해요.</p>}
    <Form action="signup" label={business?'브랜드로 무료 가입하기':'체험단으로 무료 가입하기'}
      extra={{role,version:st.policy,...(socialOnly?{socialOnly:true,provider:st.pending}:{})}}
      done={(data,b)=>{
        if(socialOnly)return go(data.ready?home(data.role):'/onboarding');
        set(b.email);tick(60);
      }}>
      {st.pending&&<>
        <label><input name="social" type="checkbox" required/>[필수] {providerNames[st.pending]} 계정 연결 동의</label>
        <p>{socialOnly?'이 계정으로 다음에도 로그인하세요.':'이메일 인증이 필요해요.'} 기존 회원은 로그인 후 계정 설정에서 연결하세요.</p>
      </>}
      {st.privateBeta&&<label>초대 코드<input name="code" type="password" autoComplete="off" pattern="[0-9a-f]{32}" title="초대받은 코드 32자리를 입력하세요" required/></label>}
      {!socialOnly&&<><Email/><Password create/></>}
      {socialOnly&&!st.sandbox&&st.inviteRequired&&<label>시험 참여 코드<input name="invite" type="password" required autoComplete="off"/></label>}
      {st.sandbox&&<p>개발용 정책 초안 · 가상 정보만 입력하세요.</p>}
      {st.docs.map(p=><details key={p.policy}><summary>{p.title} · {p.version}</summary><p>{p.body}</p><a href={policyUrl(p.policy,p.version)} target="_blank" rel="noopener">전문 보기</a></details>)}
      <label className="auth-all"><input type="checkbox" data-agree-all="" onChange={e=>{
        for(const input of e.currentTarget.form!.querySelectorAll<HTMLInputElement>('input[type=checkbox][name]'))
          input.checked=e.currentTarget.checked;
      }}/>전체 동의 (선택 항목 포함)</label>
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
    {admin&&<p>{st.trialEntry&&query.get('next')===trialStart?
      (st.trialExistingOnly?'기존 브랜드 계정으로 모집 글을 작성하려면 최고관리자 이메일과 인증 앱으로 본인을 확인한 뒤 카카오로 로그인하세요.':
      '카카오 테스트 가입을 위해 최고관리자 이메일로 로그인하고 인증 앱 코드를 입력해 주세요.'):'초대받은 계정과 인증 앱이 필요합니다.'}</p>}
    {!admin&&st.trialEntry&&<div className="trial-entry">
      <a className="btn" href={trialLogin}>{st.trialExistingOnly?'기존 카카오 브랜드 로그인':'카카오 테스트 가입 · 최고관리자 전용'}</a>
      <p>{st.trialExistingOnly?'최고관리자 인증 후 등록된 카카오 계정으로 로그인할 수 있어요. 신규 가입은 닫혀 있어요.':'관리자 인증을 마친 뒤 카카오로 브랜드와 체험단 가입을 시험할 수 있어요.'}</p>
    </div>}
    {query.has('withdraw')&&<p role="status">{query.get('withdraw')==='WITHDRAWAL_PENDING'?'탈퇴 신청이 접수되었습니다. 미해결 업무를 검토합니다.':'탈퇴 처리가 완료되었습니다.'}</p>}
    {!admin&&<SocialResult/>}
    {(sent||query.has('sent'))&&<p role="status">요청을 받았어요. 메일함을 확인해 주세요.</p>}
    {query.has('verified')&&<p role="status">가입을 완료했어요. 로그인 후 프로필을 설정해 주세요.</p>}
    {query.has('changed')&&<p role="status">변경이 완료됐어요. 새 정보로 로그인해 주세요.</p>}
    {query.has('pending')&&<p role="status">비밀번호를 바꿨어요. 새 인증 메일을 열어 가입을 마쳐 주세요.</p>}
    {!admin&&st.providers.length>0&&<>
      <Social st={st}/>
      <div className="auth-divider">또는 이메일로 로그인</div>
    </>}
    {!admin&&st.pending&&st.signupEnabled&&<a href="/signup">{providerNames[st.pending]} 인증 후 가입 이어가기</a>}
    {!admin&&st.resumeSignup&&<a href="/login?resend=1">진행 중인 이메일 인증 이어가기</a>}
    {!admin&&!st.providers.length&&!st.trialEntry&&<p className="auth-method">이메일로 로그인해 주세요. 카카오·네이버 로그인은 준비 중이에요.</p>}
    <Form action="login" label="로그인" extra={{admin}} done={data=>go(admin?'/admin-login'+location.search:data.ready?destination(data.role):'/onboarding'+location.search)}>
      <Email/><Password/>
    </Form>
    {!admin&&<>
      <div className="auth-row">{st.signupEnabled&&<Link to="/signup">무료 회원가입</Link>}<a href="/forgot">비밀번호 찾기</a></div>
      <details open={query.has('resend')}><summary>인증 메일을 받지 못했어요</summary>
        <p>가장 최근 메일만 유효해요. 1분 이내의 중복 요청은 발송하지 않아요.</p>
        <Form action="resend" label="인증 메일 다시 받기" done={()=>set(true)}><Email/></Form>
      </details>
      {!members&&st.providers.length===0&&st.sandbox&&<Social st={st}/>}
    </>}
  </>;
}
function Mfa({user,returnTo}:{user:User;returnTo?:string}){
  const [seed,set]=useState('');
  return <>
    <h2>인증 앱 확인</h2>
    {!user.enrolled&&<>
      <p>인증 앱에 STAMPEE를 추가하고 설정 키를 직접 입력하세요. 키는 안전하게 관리하세요.</p>
      {seed?<output>{seed}</output>:<Form action="mfa-enroll" label="설정 키 생성" done={d=>set(d.seed!)}/>}
    </>}
    <Form action="mfa" label="인증 코드 확인" done={()=>go(returnTo??destination('admin'))}>
      <label>인증 코드<input name="code" required autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}"/></label>
    </Form>
  </>;
}
function Onboarding({user,trial}:{user:User;trial?:boolean}){
  const business=user.role==='business';
  return <>
    <h1>{business?'브랜드 정보 등록':'체험단 프로필'}</h1>
    {user.socialOnly&&!trial&&<p role="status">계정 가입을 마쳤어요. 마지막으로 {business?'브랜드 정보를':'프로필을'} 등록해 주세요.</p>}
    {trial&&<p className="social-notice" role="status">{business?'브랜드':'체험단'} 테스트 계정으로 로그인했어요. 프로필에는 가상 정보만 입력해 주세요.</p>}
    <Form action="onboard" label={business?'브랜드 센터 열기':'체험단 활동 시작하기'} done={()=>go(destination(user.role))}>
      <Nickname label={business?'담당자 이름':'닉네임'}/>
      {business?<><label>브랜드 또는 매장 이름<input name="organization" autoComplete="organization" maxLength={80} required/></label>
        <p>{!user.socialOnly&&'초대받은 담당자는 로그인한 상태로 초대 메일을 다시 여세요. '}새 조직은 사업자 인증 대기로 시작합니다.</p></>:
        <><label>활동 지역 (선택)<input name="region" maxLength={80}/></label>
          <label>관심 분야 (선택)<select name="interest"><option value="">나중에 선택</option><option value="cafe">카페</option><option value="restaurant">맛집</option><option value="beauty">뷰티</option><option value="culture">문화</option><option value="living">생활</option></select></label>
          <details><summary>활동 채널 등록 (선택)</summary>
            <p>주소만 기록해요. 계정 소유가 인증되지는 않아요.</p>
            {Object.entries({url:'네이버 블로그',instagram:'인스타그램',youtube:'유튜브'}).map(([name,title])=>
              <label key={name}>{title}<input type="url" name={name} placeholder="https://" maxLength={1500}/></label>)}
          </details></>}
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
  if((kind==='change'||join)&&user?.socialOnly)return <p>이메일로 가입한 계정에서 링크를 확인해 주세요.</p>;
  if((kind==='change'||join)&&!user)return <><p>해당 계정으로 로그인한 뒤 메일 링크를 다시 열어 주세요.</p>{join&&<a href="/signup?role=business">브랜드로 가입하기</a>}</>;
  return <><h1>{admin?'운영자 초대':join?'조직 초대':reset?'비밀번호 재설정':'이메일 인증'}</h1>
    <Form action={admin?'admin-accept':join?'join':kind} label={join?'초대 수락':'확인'} extra={{token}}
      done={r=>go(admin?'/admin-login':join?'/business':r.status==='VERIFY_EMAIL'?'/login?pending=1':
        kind==='verify'?'/login?verified=1':'/login?changed=1')}>
      {(kind==='verify'||reset)&&<Email/>}
      {(admin||join)&&<Nickname/>}
      {!join&&<Password create={admin||reset} current={kind==='change'}/>}
    </Form></>;
}
function SocialSecurity({user,account,st}:{user:User;account:AccountData;st:Status}){
  if(!user.socialOnly)return null;
  const methods=account.social.filter(i=>st.providers.includes(i.provider)||st.trialMember&&i.provider==='kakao');
  return <section className="social-security" id="social-security">
    <h2>소셜 계정 확인</h2>
    <p>로그인 수단 변경, 내 정보 내려받기, 삭제 요청, 탈퇴 신청 전에는 연결된 계정으로 다시 인증하세요.</p>
    {user.recentSocialAuth&&<p className="social-notice" role="status">본인 확인을 마쳤어요. 인증 후 5분 안에 진행해 주세요.</p>}
    {methods.length?methods.map(({provider})=>
      <Form key={provider} secondary action="social" label={providerNames[provider]+'로 다시 인증하기'} extra={{provider,reauth:true}}/>):
      <p role="alert">지금은 소셜 인증을 이용할 수 없어요. 잠시 후 다시 시도해 주세요.</p>}
  </section>;
}
function AccountActions({user}:{user:User}){
  const {value,error,retry}=useData<Record<string,boolean|number>>('impact');
  const names:Fields={activity:'진행 중 활동',stamps:'보유 스탬프',ownership:'조직 소유',support:'미해결 문의',rewards:'교환 신청',dispute:'분쟁'};
  return <>
    <Privacy socialOnly={user.socialOnly} recentSocialAuth={user.recentSocialAuth}/>
    <details><summary>회원 탈퇴</summary>
    <p>신청 즉시 모든 기기에서 로그아웃됩니다. 처리할 업무나 잔액이 있으면 검토 대기로 전환됩니다. 원장과 운영 기록은 보존됩니다.</p>
    {value?<><p>{Object.entries(value).filter(([,v])=>v).map(([k,v])=>names[k]+(k==='stamps'?' '+v:'')).join(' · ')||'검토할 활동 없음'}</p>
      {user.socialOnly&&!user.recentSocialAuth?<a href="#social-security">소셜 계정 다시 인증하기</a>:
        <Form action="withdraw" label="탈퇴 신청" extra={{confirm:true}} done={r=>go('/login?withdraw='+r.status)}>
          {!user.socialOnly&&<Password current/>}<label><input type="checkbox" required/>탈퇴 영향을 확인했습니다.</label>
        </Form>}</>:<ReadState label="탈퇴 영향" error={error} retry={retry}/>}
    </details>
  </>;
}
function TrialCancel(){
  return <Form secondary action="kakao-trial-cancel" label="취소하고 계정 설정으로" done={()=>go(trialStart)}/>;
}
function TrialStart({trial,user}:{trial:KakaoTrial;user:User}){
  const {query}=useLocation();
  const {existingOnly}=trial;
  const result=query.get('trial');
  const heading=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{
    if(location.hash==='#kakao-signup')heading.current?.focus();
  },[]);
  return <section id="kakao-signup" className="social-security" aria-labelledby="trial-title">
    <h2 id="trial-title" ref={heading} tabIndex={-1}>{existingOnly?'기존 카카오 브랜드 로그인':'카카오로 테스트 가입'}</h2>
    {result==='cancelled'&&<p role="status" className="social-notice">카카오 인증을 취소했어요. 다시 시작할 수 있어요.</p>}
    {result==='error'&&<p role="alert">카카오 인증을 마치지 못했어요. 처음 사용한 브라우저에서 다시 시도해 주세요.</p>}
    {result==='cleanup'&&<p role="alert">테스트 토큰 폐기를 확인하지 못했어요. 카카오에서 연결된 서비스를 확인해 주세요.</p>}
    {!trial.recent?<><p className="social-notice">최고관리자 확인이 필요해요. 인증 앱에 표시된 6자리 코드를 입력하면 카카오 {existingOnly?'로그인':'가입'}을 시작할 수 있어요.</p>
      <Mfa user={user} returnTo={trialStart}/></>:trial.pending?<><p>{existingOnly?'카카오 인증을 마쳤어요. 기존 브랜드 계정을 확인하세요.':'카카오 인증을 마쳤어요. 테스트할 회원 유형을 선택해 주세요.'}</p>
      <a className="btn" href={trialChoice}>{existingOnly?'브랜드 계정 확인하기':'브랜드·체험단 선택하기'}</a><TrialCancel/></>:<>
      <p>{existingOnly?'브랜드를 등록할 때 사용한 카카오 계정으로 로그인하세요.':'카카오 로그인 후 브랜드 또는 체험단을 선택하세요.'} 관리자 계정에는 카카오를 연결하지 않아요.</p>
      <p>다시 로그인할 때 계정을 찾기 위해 카카오 회원번호를 식별값으로 변환해요. 회원번호 원문과 카카오 이메일, 프로필, 토큰은 저장하지 않아요. 탈퇴가 완료되면 로그인용 식별값을 삭제해요. 동의·운영 이력은 남아요.</p>
      <div className="auth-social">
        <Form secondary action="kakao-trial" extra={{version:trial.version}}
          label={<img className="kakao-login" src="/assets/auth/kakao-login.svg" width="224" height="46" alt={existingOnly?'기존 브랜드 카카오 로그인':'카카오 로그인으로 테스트 가입 시작'}/>}>
          <label><input type="checkbox" name="privacy" required/>[필수] 테스트용 회원번호 처리에 동의합니다.</label>
        </Form>
      </div>
      <small>프로필에는 가상 정보만 입력하세요. 실제 결제는 진행되지 않아요.</small>
    </>}
  </section>;
}
function TrialSignup({trial,role}:{trial:KakaoTrial;role:ReturnType<typeof signupRole>}){
  const heading=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{heading.current?.focus({preventScroll:true})},[role]);
  if(!trial.pending||!trial.recent)return <>
    <h1 ref={heading} tabIndex={-1}>카카오 인증이 필요해요</h1>
    <p>계정 설정에서 인증을 다시 진행해 주세요.</p>
    <a className="btn" href={trialStart}>{trial.existingOnly?'계정 설정으로 돌아가기':'테스트 가입으로 돌아가기'}</a>
  </>;
  if(trial.existingOnly&&(!trial.existing.includes('business')||role!=='business'))return <>
    <h1 ref={heading} tabIndex={-1}>등록된 브랜드를 확인할 수 없어요</h1>
    <p>사용 중인 기존 브랜드 계정만 로그인할 수 있어요. 등록할 때 사용한 카카오 계정과 계정 상태를 확인한 뒤 다시 인증해 주세요.</p>
    <TrialCancel/>
  </>;
  if(!role)return <>
    <p className="auth-progress">카카오 인증 완료 · 회원 유형 선택</p>
    <h1 ref={heading} tabIndex={-1}>어떤 유형으로 테스트할까요?</h1>
    <RoleChoices trial={trial}/>
    <p>카카오 계정 하나로 유형별 테스트 계정을 하나씩 만들 수 있어요. 이미 가입한 유형을 선택하면 해당 계정으로 로그인해요.</p>
    <TrialCancel/>
  </>;
  const name=role==='business'?'브랜드':'체험단';
  const returning=trial.existing.includes(role);
  return <>
    <p className="auth-progress">{trial.existingOnly?'카카오 인증 완료 · 기존 계정 확인':'카카오 인증 완료 · 테스트 이용 동의'}</p>
    <div className="signup-heading">
      <h1 ref={heading} tabIndex={-1}>{trial.existingOnly?'기존 브랜드 로그인':name+' 테스트 '+(returning?'로그인':'가입')}</h1>
      {!trial.existingOnly&&<Link to={trialChoice}>유형 변경</Link>}
    </div>
    <p className="social-notice">완료하면 이 브라우저에서 관리자가 로그아웃되고 {returning?'기존 ':''}{name} 테스트 계정으로 전환돼요.</p>
    <Form action="kakao-enroll" label={name+(role==='business'?'로':'으로')+(returning?' 로그인하기':' 테스트 가입하기')}
      extra={{role,version:trial.version}} done={data=>go(data.ready?(trial.existingOnly&&data.role==='business'?brandCampaign:home(data.role)):'/onboarding')}>
      <p>{trial.existingOnly?'로그인 후 모집 글 작성 화면으로 이동해요. 테스트에는 가상 정보만 입력하세요. 신규 가입과 결제는 닫혀 있어요.':'가상 정보만 입력하세요. 비공개 모집 테스트에서는 같은 카카오의 두 유형을 연결해 모집글과 신청 닉네임·메시지를 서로 보여줘요. 결제는 없어요.'}</p>
      <p>카카오 회원번호에서 만든 식별값으로 유형별 계정을 구분해요. 관리자 계정에는 연결하지 않아요. 탈퇴가 완료되면 로그인용 식별값을 삭제하고 동의·운영 이력은 보관해요.</p>
      {trial.docs.filter(p=>p.policy==='service'||p.policy==='privacy').map(p=>
        <details key={p.policy}><summary>{p.title} · {p.version}</summary><p className="policy-copy">{p.body}</p></details>)}
      <label><input name="social" type="checkbox" required/>[필수] 카카오로 {name} 테스트 계정 이용</label>
      <label><input name="service" type="checkbox" required/>[필수] 테스트 서비스 이용약관 동의</label>
      <label><input name="privacy" type="checkbox" required/>[필수] 테스트용 개인정보 수집·이용 동의</label>
    </Form>
    <TrialCancel/>
  </>;
}
function KakaoDiagnostic({test}:{test:KakaoTest}){
  const heading=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{
    if(location.hash==='#kakao-test')heading.current?.focus();
  },[]);
  return <section id="kakao-test" className="social-security" aria-labelledby="kakao-test-title">
    <h2 id="kakao-test-title" ref={heading} tabIndex={-1}>카카오 연동 테스트</h2>
    {test.result==='success'&&<p className="social-notice" role="status">연동 성공 · 카카오 인증과 회원번호 조회를 확인했어요.</p>}
    {test.result==='cancelled'&&<p className="social-notice" role="status">인증을 취소했어요. 다시 테스트할 수 있어요.</p>}
    {test.result==='error'&&<p role="alert">인증을 완료하지 못했어요. 카카오 로그인 설정과 키를 확인하고 다시 시도해 주세요.</p>}
    {test.cleanupFailed&&<p role="alert">테스트 토큰 폐기를 확인하지 못했어요. 카카오 연결 상태를 확인해 주세요.</p>}
    <p>최고관리자 전용입니다. 스탬피 회원을 만들거나 관리자 계정에 카카오를 연결하지 않아요.</p>
    <p>처음 동의하면 카카오의 연결된 서비스에 앱 이름이 표시될 수 있어요. 테스트 후 토큰 폐기를 요청하며 회원번호는 저장하지 않아요.</p>
    {test.recent?<Form secondary action="kakao-test" label="카카오 로그인 테스트 시작">
      <small>카카오 인증을 5분 안에 마쳐 주세요. 결과는 이 기기에서 3분간 확인할 수 있어요.</small>
    </Form>:<p className="social-notice" role="status">인증 앱 코드를 다시 확인한 뒤 테스트를 시작해 주세요.</p>}
  </section>;
}
function ConsentVersion({item}:{item:AccountData['history'][number]}){
  if(item.policy==='kakao_trial')return <>카카오 시험 가입 · {item.version}</>;
  return <>{({service:'서비스',privacy:'개인정보',marketing:'마케팅'} as Fields)[item.policy]??item.policy} · <a href={policyUrl(item.policy,item.version)}>{item.version}</a></>;
}
function Account({st,user}:{st:Status;user:User}){
  const {value:a,error,retry}=useData<AccountData>('account');
  const [sent,set]=useState(false);
  if(!a)return <ReadState label="계정" error={error} retry={retry}/>;
  const admin=user.role==='admin';
  const sentMail=()=>set(true);
  return <>
    <h1>계정 설정</h1>
    <p>{user.nickname} · {user.socialOnly?(a.social.map(i=>providerNames[i.provider]).join(' · ')||'소셜')+' 계정':a.email}</p>
    {admin&&user.manage&&st.kakaoTrial&&<TrialStart trial={st.kakaoTrial} user={user}/>}
    {st.trialMember&&<p className="social-notice">{st.trialExistingOnly?'기존 카카오 브랜드 계정이에요. 운영자 화면은 로그아웃 후 최고관리자로 로그인해 주세요.':'카카오 테스트 계정이에요. 다른 유형을 시험하려면 로그아웃 후 ‘카카오 테스트 가입’에서 최고관리자로 다시 인증하세요.'}</p>}
    {!admin&&<SocialResult/>}
    <SocialSecurity st={st} user={user} account={a}/>
    <a href={home(user.role)}>내 서비스로 돌아가기</a>
    {user.role==='reviewer'&&<a href="/my/profile">프로필 관리</a>}
    <Exit/>
    {sent&&<p role="status">메일함에서 초대 또는 인증 링크를 확인하세요.</p>}
    {admin&&user.manage&&st.kakaoTest&&<KakaoDiagnostic test={st.kakaoTest}/>}
    {admin&&(!st.kakaoTrial||st.kakaoTrial.recent)&&<Mfa user={user} returnTo={st.kakaoTest?'/account#kakao-test':undefined}/>}
    {user.manage&&<details><summary>운영자 초대 및 계정 정지</summary>
      <Form action="admin-invite" label="운영자 초대" done={sentMail}>
        <Email/><label>역할<select name="role">{['OPERATIONS_MANAGER','CAMPAIGN_MANAGER','REVIEW_MANAGER','REWARD_MANAGER','SUPPORT_MANAGER','CONTENT_MANAGER','ANALYST','SUPER_ADMIN'].map(v=><option key={v}>{v}</option>)}</select></label>
      </Form>
      <Form action="suspend" label="계정 정지"><label>계정 ID<input name="id" required/></label><label>정지 사유<input name="reason" required/></label></Form>
      <Form action="restore" label="계정 정지 해제"><label>계정 ID<input name="id" required/></label><label>복구 사유<input name="reason" required/></label></Form>
    </details>}
    {a.brand&&<details><summary>브랜드 정보 관리</summary>
      <p>사업자 인증 서류와 별도로 관리하는 정보예요. 담당자 이름과 브랜드 이름만 필수예요.</p>
      <Form action="brand-profile" label="브랜드 정보 저장" extra={{revision:a.brand.revision}}>
        <label>담당자 이름<input name="nickname" maxLength={40} required defaultValue={user.nickname}/></label>
        <label>브랜드 또는 매장 이름<input name="organization" maxLength={80} required defaultValue={a.brand.organization}/></label>
        {Object.entries({phone:'연락처',businessType:'사업자 유형',industry:'주요 업종',site:'홈페이지',sns:'SNS',description:'매장 또는 제품 소개'}).map(([name,label])=>
          <label key={name}>{label} (선택)<input name={name} defaultValue={a.brand?.[name]||''}
            type={['site','sns'].includes(name)?'url':name==='phone'?'tel':'text'}/></label>)}
      </Form>
    </details>}
    {user.role==='business'&&<details open><summary>소속 조직</summary><a href="/business/settings">조직 설정</a>
      {a.teams.map(t=><Form key={t.id} action="switch" label={t.name+' · '+(t.state==='verified'?'인증 완료':'인증 대기')+' · 전환'} extra={{organization:t.id}}/>)}
      {user.owner&&!user.socialOnly&&<Form action="team" label="팀원 초대" done={sentMail}><Email/></Form>}
    </details>}
    {!admin&&!st.trialMember&&<p>가입 경로 · {providerNames[a.channel]||(a.channel==='email'?'이메일':'기존 회원')}</p>}
    {!admin&&!st.trialMember&&user.socialOnly&&<details><summary>소셜 계정 연결</summary>
      <p>연결 해제는 스탬피 로그인에 적용돼요. 제공사 앱 권한은 해당 서비스에서 관리하세요.</p>
      <Social st={st} account={a}/></details>}
    <details><summary>로그인 기기와 세션</summary>
      {a.sessions.map(s=><Form key={s.id} action="revoke" label="세션 종료" extra={{id:s.id}}>
        <p>{s.id===a.current?'현재 기기':'다른 기기'} · {providerNames[s.login_provider||'']||(user.socialOnly?'소셜':'이메일')} · 마지막 사용 {new Date(s.touched_at).toLocaleString('ko-KR')}</p>
      </Form>)}
      <Form action="logout-all" label="모든 기기 로그아웃" done={()=>go('/login')}/>
    </details>
    {!user.socialOnly&&<details><summary>비밀번호 변경</summary>
      <Form action="password" label="변경 후 다시 로그인" done={()=>go(admin?'/admin-login':'/login')}><Password current/><Password create/></Form>
    </details>}
    {!admin&&!user.socialOnly&&<>
      <details><summary>이메일 변경</summary><Form action="email" label="새 주소 인증" done={sentMail}><Email/><Password current/></Form></details>
      {(!members&&st.sandbox||st.providers.length>0||a.social.length>0)&&<details><summary>소셜 계정 연결</summary><Social st={st} account={a}/></details>}
    </>}
    {!admin&&<>
      <details><summary>알림과 동의 내역</summary>
        <a href={policyUrl('marketing')}>마케팅 수신 기준 확인</a>
        <Form action="preferences" label="설정 저장">
          <label><input type="checkbox" name="notifications" defaultChecked={a.notifications}/>활동 알림</label>
          <label><input type="checkbox" name="marketing" defaultChecked={a.history.find(r=>r.policy==='marketing')?.accepted}/>마케팅 수신</label>
        </Form>
        {a.history.map((h,i)=><p key={i}><ConsentVersion item={h}/> · {h.accepted?'동의':'미동의 또는 철회'} · {new Date(h.recorded_at).toLocaleDateString('ko-KR')}</p>)}
      </details>
      <AccountActions user={user}/>
    </>}
  </>;
}
function AccountRights({user,st}:{user:User;st:Status}){
 const {value:a,error,retry}=useData<AccountData>('account');
 if(!a)return <ReadState label="계정" error={error} retry={retry}/>;
 return <>
  <SocialResult/>
  <SocialSecurity st={st} user={user} account={a}/>
  {a.email&&<p>{a.email}</p>}
  {a.history.map((e,i)=><p key={i}><ConsentVersion item={e}/> · {e.accepted?'동의':'미동의 또는 철회'}</p>)}
  <Form action="preferences" label="마케팅 수신 거부">{a.notifications&&<input type="hidden" name="notifications" value="on"/>}</Form>
 </>;
}
function Screen({path,st}:{path:string;st:Status}){
  const {query}=useLocation();
  const user=st.user,admin=path==='/admin-login';
  const toBrand=st.trialExistingOnly&&brandEntry(path,query);
  if(path==='/confirm')return <Confirm user={user}/>;
  if(user){
    if(user.role==='admin'&&!user.mfa)return <><Mfa user={user} returnTo={toBrand||path==='/account'&&location.hash==='#kakao-signup'?trialStart:undefined}/><Exit/></>;
    if(user.requiredPolicies.length&&path==='/account'&&user.ready)return <>
      <h1>계정 및 개인정보 관리</h1><AccountRights user={user} st={st}/><AccountActions user={user}/><a href={home(user.role)}>개정 정책 확인</a><Exit/>
    </>;
    if(user.requiredPolicies.length)return <><h1>개정 정책 확인</h1>
      <Form action="reconsent" label="동의하고 계속" extra={{accepted:true,versions:Object.fromEntries(user.requiredPolicies.map(p=>[p.policy,p.version]))}} done={()=>go(home(user.role))}>
       {user.requiredPolicies.map(p=><section key={p.policy}><h2>{p.title}</h2><p>{p.effective_on} 시행</p><p className="policy-copy">{p.body}</p>
       <label><input type="checkbox" required name={'consent-'+p.policy}/>[필수] {p.title} · {p.version} 동의</label></section>)}
      </Form>{user.ready&&<a href="/account">동의하지 않고 개인정보 관리 또는 탈퇴</a>}<Exit/></>;
    if(!user.ready)return <Onboarding user={user} trial={st.trialMember}/>;
    if(st.trialExistingOnly&&user.role!=='admin'&&(path===premierReview||admin&&query.get('next')===premierReview))return <>
      <h1>프리미어 심사</h1>
      <p>운영자만 심사할 수 있어요. 현재 계정에서 로그아웃한 뒤 운영자 계정으로 로그인하세요.</p>
      <Form action="logout" label="로그아웃 후 운영자 로그인" done={()=>go(premierLogin)}/>
      <a href={home(user.role)}>내 서비스로 돌아가기</a>
    </>;
    if(toBrand){
      if(user.role==='admin'&&user.manage&&st.kakaoTrial)return <>
        <h1>기존 브랜드로 모집 글 작성</h1>
        <p>계정 설정에서 카카오 인증을 마치면 기존 브랜드 계정으로 전환할 수 있어요.</p>
        <a className="btn btn-primary" href={trialStart}>카카오 로그인 계속하기</a>
        <a href="/admin">관리자 화면으로 돌아가기</a>
      </>;
      return <>
        <h1>브랜드 계정을 확인해 주세요</h1>
        <p>최고관리자 인증과 기존 카카오 브랜드 계정이 필요해요.</p>
        <Form action="logout" label="로그아웃 후 최고관리자 로그인" done={()=>go(trialLogin)}/>
        <a href={home(user.role)}>내 서비스로 돌아가기</a>
      </>;
    }
    if(path==='/signup'&&query.get('trial')==='kakao'&&user.role==='admin'&&user.manage&&st.kakaoTrial){
      const role=st.kakaoTrial.existingOnly&&!query.has('role')?'business':signupRole(query);
      return <TrialSignup key={role} trial={st.kakaoTrial} role={role}/>;
    }
    if(admin&&st.kakaoTrial&&query.get('next')===trialStart)return <a className="btn" href={trialStart}>{st.trialExistingOnly?'기존 카카오 브랜드 로그인 계속하기':'카카오 테스트 가입 계속하기'}</a>;
    if(path==='/account')return <Account st={st} user={user}/>;
    return <>{!admin&&<SocialResult/>}<p>현재 계정으로 이용할 수 있는 서비스를 확인하세요.</p><a href={home(user.role)}>내 서비스</a><a href="/account">계정 설정</a><Exit/></>;
  }
  if(path==='/signup'){
    if(st.trialExistingOnly)return <><h1>신규 가입이 닫혀 있어요</h1>
      {st.trialEntry&&<a className="btn" href={trialLogin}>기존 카카오 브랜드 로그인</a>}</>;
    const role=signupRole(query);
    return <Signup key={role} role={role} st={st}/>;
  }
  if(path==='/forgot')return <><h1>비밀번호 찾기</h1><Form action="forgot" label="재설정 메일 받기" done={()=>go('/login?sent=1')}><Email/></Form></>;
  return <Login st={st} admin={admin}/>;
}

export default function Gate({children}:{children:ReactNode}){
  return <>{members&&<aside className="journey-info" aria-label="회원 서버 안내">
    <b>로컬 회원 서버</b> · 가상 정보만 사용하세요. 인증 링크는 이 PC의 <code>.stampy-local/members/start.html</code>에서 확인하세요.
  </aside>}{lab&&<aside className="journey-info" aria-label="통합 실습 안내">
    <b>로컬 실습</b> · 합성 정보 전용 · 실제 결제 및 발송 없음
    <details><summary>공고 시각 {new Date(lab.content).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})} KST</summary>
      페이지를 연 시각 기준입니다. 이 실습의 공고에만 적용되며 인증과 결제 시각은 유지돼요.
      별도 터미널에서 <code>npm run {practiceName}:time -- YYYY-MM-DDTHH:mm</code> 으로 현재부터 365일 이내의 한국 시각을 설정하고 새로고침하세요.
      <code>npm run {practiceName}:time -- live</code> 로 현재 시각을 사용해도 진행한 단계는 유지돼요.
    </details>
  </aside>}<SessionGate>{children}</SessionGate></>;
}
function SessionGate({children}:{children:ReactNode}){
  const {path,full,query}=useLocation();
  const {value:st,error,retry}=useData<Status>('status');
  const required=/^\/(my|business|checkout|admin|rewards|onboarding|account)(\/|$)/.test(path);
  const special=/^\/(signup|forgot|login|admin-login|confirm|account|onboarding)$/.test(path);
  useEffect(()=>{
    if(!st)return;
    if(path==='/login'&&st.user?.socialOnly&&query.get('social')==='cancelled'){
      location.replace('/account?social=cancelled');
      return;
    }
    const check=()=>{
      if(document.visibilityState!=='visible')return;
      api<Status>('/auth/status').then(({user})=>{
        if(user?.id!==st.user?.id||user?.organization_id!==st.user?.organization_id||user?.mfa!==st.user?.mfa||
          user?.recentSocialAuth!==st.user?.recentSocialAuth||
          user?.verification!==st.user?.verification||JSON.stringify(user?.requiredPolicies)!==JSON.stringify(st.user?.requiredPolicies)){
          clearMarkers();location.reload();
        }
      }).catch(()=>{if(required)location.reload()});
    };
    document.addEventListener('visibilitychange',check);
    if(!st.user&&required){
      if(st.trialEntry&&(path==='/account'&&location.hash==='#kakao-signup'||st.trialExistingOnly&&brandEntry(path,query)))location.replace(trialLogin);
      else location.replace((path.startsWith('/admin')?'/admin-login':'/login')+'?next='+encodeURIComponent(path.startsWith('/checkout/')?'/business/orders':full));
    }
    return ()=>document.removeEventListener('visibilitychange',check);
  },[st,required,full,path]);
  const navigation=st?{privateBeta:st.privateBeta,betaEvidence:st.betaEvidence,role:st.user?.role??null,signupEnabled:st.signupEnabled,trialCampaigns:st.trialCampaigns}:undefined;
  const content=<AuthNav.Provider value={navigation}>{children}</AuthNav.Provider>;
  if(!required&&!special)return content;
  if(!st||required&&!st.user)return <div className="auth-box"><ReadState label="로그인 상태" error={error} retry={retry}/></div>;
  const u=st.user;
  if(path==='/business/trial'||path==='/my/trial'){
    const brand=u?.role==='business';
    const allowed=st.trialCampaigns&&u?.ready&&!u.requiredPolicies.length&&
      (brand?path==='/business/trial':u.role==='reviewer'&&path==='/my/trial');
    return <AuthNav.Provider value={navigation}><Layout>{allowed?
      <TrialBoard key={u.id} brand={brand} entry={trialStart}
        switchForm={<Form secondary action="logout" label="로그아웃 후 최고관리자 인증하기" done={()=>go(trialLogin)}/>}/>:
      <section className="auth-box card"><h1>계정을 확인해 주세요</h1>
        <p>이 화면은 {path==='/business/trial'?'브랜드':'체험단'} 카카오 테스트 계정으로만 열 수 있어요.</p>
        <Link className="btn" to={home(u?.role)}>내 화면으로 돌아가기</Link>
        <Link className="btn" to="/account">계정 설정</Link></section>}</Layout></AuthNav.Provider>;
  }
  if(!special&&u?.ready&&!u.requiredPolicies.length&&(((path.startsWith('/business')||path.startsWith('/checkout/'))&&u.role==='business')||(path.startsWith('/admin')&&u.role==='admin'&&u.mfa)||
      (/^\/(my|rewards)/.test(path)&&u.role==='reviewer')))return content;
  const cover=!u && (path==='/signup'||path==='/login');
  const signup=path==='/signup';
  const brand=signup&&signupRole(query)==='business';
  return <AuthNav.Provider value={navigation}><Layout><div className={cover?'atlas-account':undefined}>
    {cover&&<aside className="atlas-jacket" aria-hidden="true">
      <b>취향을 따라<br/>동네 한 바퀴.</b>
      <Island cat={signup&&!brand?'living':'food'} size={360}/>
      <Mascot pose="flag" size={80}/>
    </aside>}
    <section className="auth-box card">
      {!cover&&!path.startsWith('/admin')&&u?.role!=='admin'&&<Mascot pose="joy" size={80}/>}
      <Screen path={path} st={st}/>
      {!u&&path!=='/login'&&(signup?<p className="signup-login">이미 회원이신가요? <Link to="/login">로그인</Link></p>:<a href="/login">회원 로그인</a>)}
    </section>
  </div></Layout></AuthNav.Provider>;
}
