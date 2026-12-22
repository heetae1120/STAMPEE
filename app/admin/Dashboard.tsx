import { Link } from '../router';
import { auditLabel } from './auditLabels';
import { displayTime, label } from '../phase02/model';
import { DataState, useBusinessData } from '../business/model';
import { number, type DashboardData } from './model';

const periods={'7d':'최근 7일','30d':'최근 30일','90d':'최근 90일',all:'전체 기간'};
// Each label says exactly what is counted, so nobody reads a count as revenue or performance.
const groups:Record<string,{title:string;link?:string;rows:Record<string,string>}>={
 members:{title:'가입 회원',link:'/admin/members',rows:{total:'전체 회원 · 탈퇴 완료 제외',unverified:'이메일 인증 대기',brands:'활성 브랜드 회원',reviewers:'활성 체험단 회원'}},
 verification:{title:'사업자 인증',link:'/admin/verification',rows:{waiting:'검수 대기',reviewing:'검수 진행 중'}},
 campaigns:{title:'캠페인',link:'/admin/campaigns',rows:{total:'전체 캠페인',applications:'누적 신청 · 취소 포함',no_shows:'노쇼 상태',awaiting_review:'검토 대기 캠페인',created_in_period:'기간 내 등록 캠페인',
  applications_in_period:'기간 내 신청',selected_in_period:'기간 내 신청 중 선정'}},
 reviews:{title:'리뷰 검수',link:'/admin/inbox?kind=review_moderation',rows:{awaiting_moderation:'검수 대기 리뷰',approved_in_period:'기간 내 승인',
  changes_in_period:'기간 내 보완 요청',overdue:'마감 지난 미제출'}},
 reviewers:{title:'리뷰어',link:'/admin/reviewers',rows:{total:'리뷰어 계정',restricted:'신청 제한 중'}},
 business:{title:'사업자·매장',link:'/admin/business',rows:{organizations:'사업자 조직',venues_unverified:'검증 전 매장',venues_map_pending:'지도 노출 대기 매장'}},
 support:{title:'고객지원',link:'/admin/support',rows:{reviewer_open:'처리 중 리뷰어 문의',business_open:'처리 중 사업자 문의',received_in_period:'기간 내 접수 문의'}},
 stamps:{title:'스탬프 원장',link:'/admin/rewards',rows:{awarded_in_period:'기간 내 리뷰 승인 적립',other_movements_in_period:'기간 내 보정·교환 증감',outstanding_balance:'전체 리뷰어 잔액 합계'}},
 rewards:{title:'리워드 교환',link:'/admin/rewards',rows:{requested:'처리 대기 교환',fulfilled_in_period:'기간 내 지급 완료',cancelled_in_period:'기간 내 취소·환급',low_stock:'재고 부족 상품'}},
 disputes:{title:'분쟁',link:'/admin/support',rows:{open:'진행 중 분쟁',resolved_in_period:'기간 내 종결'}},
 automation:{title:'자동화',link:'/admin/automation',rows:{flags_open:'자동 표시된 미처리 작업',last_run_matched:'최근 실행 확인 건수'}},
};
export default function Dashboard({query,revision}:{query:URLSearchParams;revision:number}){
 const period=query.get('period')??'30d';
 const data=useBusinessData<DashboardData>('/admin/console/dashboard?period='+encodeURIComponent(period),revision);
 return <>
  <div className="ac-head"><h1 className="h1">운영 대시보드</h1>
   <nav className="ac-seg" aria-label="집계 기간">{Object.entries(periods).map(([key,name])=>
    <Link key={key} to={'/admin?period='+key} aria-current={key===period?'true':undefined}>{name}</Link>)}</nav>
  </div>
  <DataState state={data}>{d=><>
   {__HOSTED__&&d.sections.members&&<nav className="ac-seg" aria-label="최고 관리자 바로가기">
    <Link to="/admin/operations">시스템·연동 상태</Link><Link to="/admin/verification">인증 검수</Link>
    <Link to="/admin/orders">주문·환불</Link><Link to="/admin/finance">매출·정산</Link>
   </nav>}
   {d.sections.campaigns&&<nav className="ac-seg" aria-label="검수 대기 목록">
      <Link to="/admin/inbox?kind=campaign_review">모집 검토 대기 {number(d.sections.campaigns.awaiting_review)}</Link>
      {d.sections.reviews&&<Link to="/admin/inbox?kind=review_moderation">리뷰 검수 대기 {number(d.sections.reviews.awaiting_moderation)}</Link>}
   </nav>}
   <p className="muted">{displayTime(d.generatedAt)}에 집계했어요. 기간 표시가 없는 항목은 전체 현황입니다.</p>
   <div className="ac-metrics">{Object.entries(groups).filter(([key])=>d.sections[key]).map(([key,g])=>
    <section className="ac-panel" key={key}><h2>{g.link?<Link to={g.link}>{g.title}</Link>:g.title}</h2>
     <dl>{Object.entries(g.rows).map(([row,name])=><div key={row}><dt>{name}</dt><dd className="num">{number(d.sections[key][row])}</dd></div>)}</dl>
     {key==='campaigns'&&typeof d.sections.campaigns.byState==='object'&&<p className="ac-states">{Object.entries(d.sections.campaigns.byState).map(([state,n])=>
      <span key={state}>{label(state)} {n}</span>)}</p>}
    </section>)}</div>
   {d.recent&&<section className="ac-panel"><h2><Link to="/admin/audit">최근 운영 기록</Link></h2>
    {d.recent.length?<ul className="ac-rows">{d.recent.map(r=><li key={r.id}><span title={r.action}>{auditLabel(r.action)}</span><span className="muted">{r.actor_id??'시스템'} · {displayTime(r.created_at)}</span></li>)}</ul>:<p className="muted">아직 기록이 없어요.</p>}
   </section>}
  </>}</DataState>
 </>;
}
