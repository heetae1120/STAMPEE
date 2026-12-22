import {useRef,useState} from 'react';
import {Link} from '../router';
import {api} from '../phase02/model';
import {Badge,ConsoleForm} from './ui';

const workerLabels={fresh:'정상 수신',missing:'실행 기록 없음',stale:'2분 이상 지연',future:'서버 시각 확인 필요'};
const policyLabels={service:'이용약관',privacy:'개인정보 처리',marketing:'마케팅 수신'};
const approvalLabels={signup:'공개 가입',transactions:'거래 메일',payment:'운영 결제',indexing:'검색 공개'};
const issueLabels={DB_OR_OWNER:'DB 연결과 최고 관리자 인증 앱',POLICIES:'가입 정책 3종',INTAKE:'점검 모드와 신규 가입 설정',
  WORKER_OR_MAIL:'작업자와 거래 메일',AUTH_MAIL:'인증메일 전달 상태',INVITATION_RELEASE:'외부 초대 승인 기록'};
export interface LaunchState {
  invitation?:{local:boolean;issues:(keyof typeof issueLabels)[]};
  authMail?:{accepted:number;delivered:number;issues:number;local:number};
  worker:keyof typeof workerLabels; binding:boolean;ownerMfa:boolean;overdue:number;failed:number;mailIssues:number;
  policies:{policy:keyof typeof policyLabels;ready:boolean}[];
  decisions:{approved:number;total:number};approvals:Record<keyof typeof approvalLabels,boolean>;
  canStop:boolean;controlsValid:boolean;stopped:boolean;versions:Record<string,number>;
  switches:{key:string;label:string;applied:boolean;valid:boolean}[];beta:boolean;privateBeta:boolean;grants:number;
}

export function Launch({data:d,refresh,message,onResult}:{
  data:LaunchState;refresh:()=>void;message:string;onResult:(text:string)=>void
}){
 const [code,setCode]=useState('');
 const invitation=useRef<HTMLDetailsElement>(null);
 function dismiss(){
   setCode('');
   refresh();
 }
 const signup=d.switches.find(s=>s.key==='pause.signup');
 const blocked=d.invitation&&!d.invitation.local&&d.invitation.issues.length>0;
 const revokeOnly=blocked||!signup?.valid||signup.applied;
 return <>
  <div className="ac-head"><h2>출시 준비 점검</h2>
    <button className="btn btn-sm" onClick={refresh}>상태 확인</button></div>
  {message&&<p role="status">{message}</p>}
  <p><Badge tone={d.worker==='fresh'?'ok':'warn'}>작업자 · {workerLabels[d.worker]}</Badge>{' '}
    <Badge tone={d.binding?'ok':'bad'}>DB 환경 {d.binding?'일치':'불일치'}</Badge>{' '}
    <Badge tone={d.ownerMfa?'ok':'bad'}>최고 관리자 인증 앱 {d.ownerMfa?'등록':'점검 필요'}</Badge></p>
  <p>작업 실패 {d.failed}건 · 10분 초과 대기 {d.overdue}건 · 거래 메일 점검 {d.mailIssues}건</p>
  {d.invitation&&d.authMail&&<section className="ac-beta-check" aria-label="외부 초대 준비">
    <h3>외부 초대 준비</h3>
    <p>{d.invitation.local?'로컬 실습 전용 · 실제 메일은 발송되지 않아요.':
      blocked?'새 초대 중지 · 기존 초대는 철회할 수 있어요.':'내부 점검 통과 · 실제 수신과 참가자 승인을 별도로 확인하세요.'}</p>
    <p>최근 24시간 인증메일 · 발송사 접수 {d.authMail.accepted}건 · 수신 서버 전달 {d.authMail.delivered}건 · 점검 필요 {d.authMail.issues}건
      {d.invitation.local&&` · 로컬 수신함 ${d.authMail.local}건`}</p>
    <p className="ac-note">수신 서버 전달은 받은편지함 확인과 다릅니다. 반송·지연·결과 미확인 건은 재발송 전에 확인하세요.</p>
    {!!d.invitation.issues.length&&<p>확인 항목 · {d.invitation.issues.map(k=>issueLabels[k]).join(' · ')}</p>}
    {d.canStop&&<Link to="/admin/policies" className="btn btn-sm">베타 정책 초안 검토</Link>}
  </section>}
  {d.worker!=='fresh'&&<p className="notice warn">작업자 실행과 DB 연결을 확인하세요. 중단된 작업의 저장 결과를 대조한 뒤 재개하세요.</p>}
  <details>
    <summary>운영 승인과 정책 · {d.decisions.total}건 중 {d.decisions.approved}건 승인</summary>
    <p>{(Object.keys(approvalLabels) as (keyof typeof approvalLabels)[]).map(k=>
      approvalLabels[k]+(d.approvals[k]?' 승인 기록 있음':' 차단')).join(' · ')}</p>
    <p>가입 정책 · {d.policies.map(p=>policyLabels[p.policy]+(p.ready?' 확인':' 검토 필요')).join(' · ')}</p>
    <p className="ac-note">가입 정책은 현재 효력이 있는 게시본을 확인해요. 문서 승인만으로 서비스가 공개되지 않아요.
      실제 공급자 연동, 백업 복원과 배포 승인은 별도 검증이 필요해요.</p>
    <Link to="/admin/settings">운영 설정과 정책 결정 보기</Link>
  </details>
  {d.beta&&d.canStop&&<details ref={invitation} onToggle={e=>{
    if(!e.currentTarget.open&&code)dismiss();
  }}>
    <summary>{d.privateBeta?'비공개 베타 초대':'제한 가입 실습'} · {code?'코드 전달 대기':`허용 대기 ${d.grants}건`}</summary>
    <p>초대할 이메일과 회원 유형을 지정하세요. 허용은 24시간 동안 한 번 유효해요. 가입 신청 후에는 철회할 수 없어요.</p>
    {revokeOnly&&!blocked&&<p className="notice warn">신규 가입이 중지되어 허용을 추가할 수 없어요. 기존 허용만 철회할 수 있어요.</p>}
    {!code&&<ConsoleForm button={d.privateBeta?'초대 승인 또는 철회':'가입 허용 설정 저장'} onDone={d.privateBeta?undefined:refresh} run={async f=>{
      setCode('');
      const result=await api<{code?:string}>('/admin/console/operations/beta',Object.fromEntries(f));
      if(result.code&&invitation.current?.open)setCode(result.code);
      else if(d.privateBeta)refresh();
      onResult(f.get('action')==='allow'?'가입을 한 번 허용했어요.':'가입 허용을 철회했어요.');
    }}>
      <label>{document.querySelector('meta[name="stampy-journey"]')?'실습 이메일 (@stampy.test)':'초대 이메일'}<input name="email" type="email" autoComplete="off" required maxLength={254}/></label>
      <label>회원 유형<select name="role" required defaultValue=""><option value="" disabled>유형 선택</option>
        <option value="business">브랜드</option><option value="reviewer">체험단</option></select></label>
      <label>처리<select name="action" required>{!revokeOnly&&<option value="allow">가입 허용</option>}<option value="revoke">허용 철회</option></select></label>
    </ConsoleForm>}
    {code&&<div className="ac-invite"><p>초대받은 분에게만 아래 일회용 코드를 전달하세요. 메일은 자동 발송되지 않아요. 초대 창을 접거나 화면을 벗어나면 다시 볼 수 없어요. 분실하면 허용을 철회한 뒤 다시 승인하세요.</p>
      <output data-invitation="">{code}</output>
      <button type="button" className="btn" onClick={dismiss}>전달 완료 · 코드 숨기기</button></div>}
  </details>}
  <details>
    <summary>신규 접수 관리 · {d.stopped?'일괄 중지 중':'중지 항목 확인'}</summary>
    <p>가입·모집·신청·주문·결제·리워드 교환과 선택 분석을 중지하고 점검 안내를 표시해요.
      기존 로그인과 내역 조회, 환급·환불 처리는 유지돼요.</p>
    <ul className="ac-rows">{d.switches.map(s=><li key={s.key}>{s.label}
      <Badge tone={!s.valid?'bad':s.applied?'info':undefined}>{!s.valid?'설정 확인 필요':s.applied?'적용':'미적용'}</Badge></li>)}</ul>
    {!d.controlsValid?<p role="alert">설정 누락 또는 형식 오류가 있어요. DB 설정과 변경 이력을 대조하세요.</p>:
      d.canStop&&!d.stopped&&<ConsoleForm button="신규 접수 일괄 중지" confirm="신규 접수를 중지하고 점검 안내를 표시할까요? 재개할 때는 항목별 확인이 필요해요."
        onDone={refresh} run={async f=>{
          await api('/admin/console/operations/stop',{versions:d.versions,reason:f.get('reason')});
          onResult('신규 접수를 중지했어요.');
        }}>
        <label>중지 사유<select name="reason" defaultValue="" required>
          <option value="" disabled>사유 선택</option><option value="service">서비스 장애</option>
          <option value="security">보안 점검</option><option value="integrity">원장·거래 대조</option><option value="drill">중지 훈련</option>
        </select></label>
      </ConsoleForm>}
    <p className="ac-note">재개 전 원장·결제·발송을 대조하고 <Link to="/admin/settings">운영 설정</Link>에서 항목별로 검토하세요.</p>
  </details>
 </>;
}
