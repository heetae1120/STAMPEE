import { DataState, useBusinessData } from '../business/model';
import { PageHead, StateView, Status, Tabs } from '../components/system';
import { ActionForm, Field } from '../phase02/forms';
import { api, displayTime, LocalError } from '../phase02/model';
import { Link } from '../router';
import type { PageContext } from './pages';

const roles = {all:'전체', business:'브랜드', reviewer:'체험단'};
const channels:Record<string,string>={all:'모든 경로',email:'이메일',kakao:'카카오',naver:'네이버',owner_trial:'소유자 시험',unknown:'경로 미확인'};
const states = {
  EMAIL_UNVERIFIED:'이메일 인증 대기', ACTIVE:'정상', RESTRICTED:'이용 제한',
  SUSPENDED:'정지', WITHDRAWAL_PENDING:'탈퇴 검토 중', WITHDRAWN:'탈퇴',
};
interface Member {
  account_id:string; role:'business'|'reviewer'; created_at:string; status:keyof typeof states;
  signup_channel:string;last_login:string|null;providers:string[];
  masked_email:string|null; verified:boolean; onboarded:boolean;
  organizations:number|null; verified_organizations:number|null;
}
interface Directory {
  channels:{channel:string;total:number;week:number}[];rows:Member[]; page:number; hasMore:boolean; totals:Record<Member['role'],number>;
}

function progress(m:Member) {
  if (m.role==='reviewer') return m.onboarded?'프로필 설정 완료':'프로필 설정 전';
  if (!m.organizations) return '조직 등록 전';
  if (m.organizations===1) return m.verified_organizations?'사업자 인증 완료':'조직 등록 완료 · 사업자 미인증';
  return '소속 조직 '+m.organizations+'곳 중 '+m.verified_organizations+'곳 사업자 인증 완료';
}

export default function Members({query,revision,refresh}:PageContext) {
  const role = query.get('role') ?? 'all';
  const channel=query.get('channel')??'all';
  const params = new URLSearchParams({role,channel,page:query.get('page')??'1'});
  const state = useBusinessData<Directory>('/admin/console/privacy/members?'+params,revision);
  const link = (r:string,p=1,source=channel)=>'/admin/members?'+new URLSearchParams({role:r,channel:source,page:String(p)});
  const totals = state.data?.totals;
  const counts = totals && {...totals,all:totals.business+totals.reviewer};
  return <>
    <PageHead title="가입 회원" actions={<button className="btn btn-sm" onClick={refresh}>새로고침</button>}>
      최근 가입한 회원부터 보여드려요. 이메일 인증을 기다리는 계정도 포함해요.
    </PageHead>
    <Tabs label="회원 유형" items={(Object.keys(roles) as (keyof typeof roles)[]).map(key=>({
      label:roles[key],count:counts?.[key],to:link(key),
    }))} current={to=>to===link(role)}/>
    {state.error instanceof LocalError && state.error.status===403 &&
      <Link className="btn btn-sm" to={'/account?next='+encodeURIComponent('/admin/members?'+params)}>인증 앱 다시 확인</Link>}
    <DataState state={state} retry={refresh}>{d=><>
      <nav className="ac-seg" aria-label="가입 경로">
        <Link className="btn btn-sm" to={link(role,1,'all')} aria-current={channel==='all'?'page':undefined}>모든 경로</Link>
        {d.channels.map(c=><Link key={c.channel} className="btn btn-sm" to={link(role,1,c.channel)}
          aria-current={channel===c.channel?'page':undefined}>{channels[c.channel]} {c.total}명 · 최근 7일 {c.week}명</Link>)}
      </nav>
      <p>현재 가입 경로 · {channels[channel]} / <a href="/admin/operations">인증 실패 확인</a> / <a href="/admin/audit">관리자 변경 이력</a></p>
      {d.rows.length?<section className="ac-panel"><ul className="ac-rows ac-members" aria-label="가입 회원 목록">{d.rows.map(m=>
        <li key={m.account_id} data-channel={m.signup_channel}>
          <div className="ac-inbox-main">
            <p><strong>{roles[m.role]}</strong> · {m.masked_email??'주소 비공개'} · ID {m.account_id.slice(0,8)}</p>
            <p>{channels[m.signup_channel]} 가입 · {displayTime(m.created_at)} · {m.onboarded?'가입 완료':'가입 미완료'}</p>
            <p>마지막 로그인 {m.last_login?displayTime(m.last_login):'기록 없음'}</p>
            {m.status!=='WITHDRAWN'&&<p>소셜 연결 · {m.providers.map(p=>channels[p]).join(', ')||'없음'}</p>}
          </div>
          <div className="ac-inbox-main">
            <p><Status tone={m.status==='ACTIVE'?'ok':'neutral'}>{states[m.status]}</Status></p>
            {(m.verified||m.masked_email==='소셜 계정')&&m.status!=='WITHDRAWN'&&<p>{m.verified?'이메일 인증 완료':'소셜 계정 인증 완료'} · {progress(m)}</p>}
            {(m.status==='ACTIVE'||m.status==='SUSPENDED')&&<details>
              <summary>{m.status==='ACTIVE'?'계정 정지':'정지 해제'}</summary>
              <ActionForm secondary button={m.status==='ACTIVE'?'모든 기기에서 로그아웃하고 정지':'정지 해제 후 재로그인 허용'}
                run={f=>api(m.status==='ACTIVE'?'/auth/suspend':'/auth/restore',{id:m.account_id,reason:f.get('reason')})}
                onDone={refresh}>
                <Field name="reason" label="처리 사유 (개인정보 제외)" required/>
              </ActionForm>
            </details>}
          </div>
        </li>)}</ul></section>:<StateView compact title="표시할 회원이 없어요"/>}
      {(d.page>1||d.hasMore)&&<nav className="ac-head" aria-label="회원 목록 페이지">
        {d.page>1&&<Link className="btn btn-sm" to={link(role,d.page-1)}>이전</Link>}
        <span>{d.page}페이지</span>
        {d.hasMore&&<Link className="btn btn-sm" to={link(role,d.page+1)}>다음</Link>}
      </nav>}
    </>}</DataState>
  </>;
}
