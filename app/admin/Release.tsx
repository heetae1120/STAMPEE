import {Launch,type LaunchState} from './Launch';
import {useState} from 'react';
import {View,date} from '../compliance/Common';
type Values=Record<string,number>;
type Data={measured:boolean;mode:string;counts:Values;summary:Values;channels:Record<string,Values>;
 sales?:{mode:string;summary:Values;brands:{label:string;count:number}[];contribution:number|null}};
const steps={sign_up_complete:'리뷰어 가입',reviewer_onboarding_complete:'프로필 설정',application_complete:'신청 완료',experience_complete:'체험 완료',
 view_business_landing:'사업자 소개',business_signup_complete:'브랜드 가입',business_verification_complete:'인증 완료',view_service_product:'상품 조회',
 quote_generated:'견적 생성',campaign_draft_created:'캠페인 작성',campaign_approved:'검토 승인',begin_checkout:'주문 생성',purchase:'유료 승인',free_promotion:'무료 구매',campaign_published:'모집 시작',repeat_purchase:'재구매',refund:'환불'};
export function Marketing(){
 const [model,change]=useState('last');
 return <><h1 className="h1">마케팅 분석</h1>
 <label>유입 기준 <select value={model} onChange={e=>change(e.target.value)}><option value="first">최초</option><option value="last">최근</option></select></label>
 <View<Data> path={'/admin/console/marketing?period=30d&model='+model}>{(d,refresh)=><>
  <h2>최근 30일 · {d.mode} · 외부 전송 중지</h2>
  <p>동의한 세션 중 보존 중인 기록만 집계해요.</p>
  {!d.measured?<p>유입 데이터 미수집</p>:<>
   <p>방문 {d.summary.visits} · 첫 체험 {d.summary.firstExperience}</p>
   {Object.entries({signupRate:'리뷰어 가입률',applyRate:'첫 신청률',repeatRate:'반복 체험률'}).map(([k,v])=><p key={k}>{v} {d.summary[k]==null?'계산 불가':d.summary[k]+'%'}</p>)}
   <h2>단계별 기록</h2>
   {Object.entries(steps).map(([key,label])=><p key={key}>{label} {d.counts[key]??0}건</p>)}
   <h2>채널별 유입</h2>{Object.entries(d.channels).map(([k,c])=><p key={k}>{k} · 방문 {c.visits} · 가입 {c.registrations} · 구매 {c.purchases}</p>)}
  </>}
  {d.sales&&<><h2>주문 원장 · {d.sales.mode} · 운영 매출 미수집</h2>
   {Object.entries({orders:'유료 주문 수',gross:'승인액',refunded:'환불액',net:'순결제액',average:'평균 구매액'}).map(([k,v])=><p key={k}>{v} {d.sales!.summary[k]?.toLocaleString()??'자료 없음'}</p>)}
   {d.sales.brands.map(b=><p key={b.label}>브랜드 {b.label} · {b.count}회</p>)}
   <p>실제 귀속 비용 기준 공헌이익 {d.sales.contribution??'산출 보류'}</p></>}
  <p>광고비 자료가 없어 CAC와 ROAS를 계산하지 않아요.</p>
  <button className="btn" onClick={refresh}>다시 집계</button>
 </>}</View></>;
}
const mailStates:Record<string,string>={held:'발송 보류',queued:'발송 대기',sending:'처리 중',accepted:'접수',
 delivered:'수신 서버 도착',failed:'실패',unknown:'접수 불명',bounced:'반송',suppressed:'발송 제한',cancelled:'취소'};
const areas={kakao:'카카오 인증',naver:'네이버 인증',login:'이메일 로그인',signup:'가입·인증',recruitment:'모집 처리',application:'신청',web:'웹 서버',worker:'작업자'};
const reasons={rejected:'요청 거절',limited:'횟수 제한',paused:'접수 중지',unavailable:'연결·서비스 지연',internal:'처리 오류'};
const services={identity:'회원 인증',storage:'비공개 증빙',mail:'인증메일'};
const connection={blocked:'차단',local:'로컬 전용',startup:'서버 시작 시 확인',configured:'설정됨 · 연결 검증 필요'};
type Health={
  observed:string;pending:number;verification:number;waiting:number;free:boolean;
  failures:{scope:keyof typeof areas;category:keyof typeof reasons;count:number;latest:string}[];
  services:Record<keyof typeof services,keyof typeof connection>;
  mail:{issues:number;delivered:number;accepted:number;local:number};
};
function HealthSummary({data:d,invite}:{data:Health;invite:boolean}){
 const total=(area:keyof typeof areas)=>d.failures.reduce((n,item)=>n+(item.scope===area?item.count:0),0);
 return <section aria-label="운영 상태" className="ac-beta-check">
  <h3>운영 상태 · {date(d.observed)}</h3>
  <p>사업자 검토 대기 {d.verification}건 · 미처리 작업 {d.pending}건
   {d.free&&` · 시작 시각이 지난 무료 예약 ${d.waiting}건`}</p>
  <p>현재 시간과 직전 23시간의 실패 응답</p>
  <p>가입·인증 {total('signup')}건 · 모집 처리 {total('recruitment')}건 · 신청 {total('application')}건</p>
  <details><summary>오류와 거절 사유 확인</summary>
    <p className="ac-note">입력 오류·중복 요청과 일시 중지도 포함합니다. 연결 장애 중 저장하지 못한 기록은 서버 로그에서 확인하세요.</p>
    {d.failures.length?<ul className="ac-rows">{d.failures.map(f=><li key={f.scope+f.category}>
      {areas[f.scope]} · {reasons[f.category]} {f.count}건 · 최근 {date(f.latest)}
    </li>)}</ul>:<p>저장된 오류가 없어요.</p>}
  </details>
  <p>{(Object.keys(services) as (keyof typeof services)[]).map(k=>services[k]+' · '+connection[d.services[k]]).join(' / ')}</p>
  {!invite&&<p>최근 24시간 인증메일 · 발송사 접수 {d.mail.accepted}건 · 수신 서버 전달 {d.mail.delivered}건 · 점검 필요 {d.mail.issues}건 · 로컬 {d.mail.local}건</p>}
  <p className="ac-note">상태 확인은 외부 요청을 보내지 않습니다. 설정과 실제 수신 여부를 따로 확인하세요.</p>
 </section>;
}
type Ops={health?:Health;launch:LaunchState;origin:string;mode:string;indexing:boolean;publicPages:number;sitemap:number;tracking:boolean;auth:string;payment:string;configured:Record<string,boolean>;
 mailAttention:{kind:string;state:string;attempts:number;changed_at:string}[];
 mail:{state:string;count:number}[];db:Record<string,string>;jobs:{kind:string;status:string;count:number}[];recent:{kind:string;attempts:number}[]};
export function Operations(){
 const [message,onResult]=useState('');
 return <View<Ops> path="/admin/console/operations">{(d,refresh)=><>
   <h1 className="h1">시스템 및 외부 연동</h1>
   <p>{d.origin} · {d.mode} · 웹, API, DB 응답 확인 · {d.db.migration}</p>
   <Launch data={d.launch} refresh={refresh} message={message} onResult={onResult}/>
   {d.health&&<HealthSummary data={d.health} invite={!!d.launch.invitation}/>}
   <p>마지막 작업자 실행 {d.db.worker?date(d.db.worker):'수신 기록 없음'}</p>
   <p>업무 경고 {d.db.alerts} · 대사 확인 {d.db.reconciliation} · 음수 잔액 {d.db.negative} · 재고 차이 {d.db.stock}</p>
   <h2>작업 처리</h2>
   <p>인증 메일 · 발송 접수 {d.db.auth_accepted}건 · 수신 서버 도착 {d.db.auth_delivered}건 · 반송·실패·신고 {d.db.auth_rejected}건</p>
   <p>인증 {d.auth} · 발송 점검 {d.db.mail_attention}건 · 결제 {d.payment} · {d.launch.approvals.payment?'결제 승인 기록 있음':'운영 결제 차단'}</p>
   <p>가입·파일 복구 대기 {d.db.recovery}건 · {d.launch.approvals.transactions?'거래 메일 승인 기록 있음':'거래 메일은 외부 발송 중지'}</p>
   <h2>거래 메일</h2>
   <p>{d.mode==='test'?'로컬 시험 기록입니다. 실제 메일은 발송되지 않아요.':'접수와 수신 서버 도착은 별도 상태예요.'}</p>
   {d.mail.length?d.mail.map(r=><p key={r.state}>{mailStates[r.state]} · {r.count}건</p>):<p>처리 이력 없음</p>}
   {d.mailAttention.length>0&&<>
     <h3>점검할 발송 기록 · 최근 20건</h3>
     <p className="ac-note">예정 시각이 10분 넘게 지난 대기 건과 5분 넘게 처리 중인 건은 작업자와 접수 기록을 확인하세요. 접수 불명은 자동으로 다시 보내지 않아요. 공급처 기록을 먼저 확인하세요. 실패는 발신 설정을 확인하고 반송은 발송 제한을 유지하세요.</p>
     <ul className="ac-rows">{d.mailAttention.map((r,i)=><li key={i}>{r.kind} · {mailStates[r.state]} · {r.attempts}회 시도 · {date(r.changed_at)}</li>)}</ul>
   </>}
   <p>배포 대상 PDF 작업자 검증 대기</p>
   {d.jobs.map(j=><p key={j.kind+j.status}>{j.kind} · {j.status} {j.count}건</p>)}
   <h2>최근 작업 오류</h2>
   {d.recent.length?d.recent.map((r,i)=><p key={i}>{r.kind} · {r.attempts}회 시도</p>):<p>오류 기록 없음</p>}
   <h2>검색 및 마케팅</h2>
   <p>검색 {d.indexing?'허용':'차단'} · 공개 {d.publicPages} · 사이트맵 {d.sitemap} · 선택 분석 {d.tracking?'시험 가능':'중지'} · 이벤트 {d.db.events}</p>
   {Object.entries(d.configured).map(([k,v])=><p key={k}>{k} · {v?'설정 감지, 검증 대기':'미설정'}</p>)}

 </>}</View>;
}
