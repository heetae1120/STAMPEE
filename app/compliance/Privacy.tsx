import {publicPost} from '../data/related';
import {managed} from '../auth/managed';
import {useState} from 'react';
import {ActionForm,Field,Area,Select} from '../phase02/forms';
import {api} from '../phase02/model';
import {View,Check,date,adminPath,saveBlob} from './Common';

const kinds:Record<string,string>={access:'열람',correct:'정정',question:'문의',delete:'삭제 요청',export:'내보내기 요청'};
const states:Record<string,string>={received:'접수',reviewing:'검토 중',answered:'답변',denied:'거절'};
type RequestRow={kind:string;id:string;message:string;response:string;state:string;version:number;created_at:string;account?:string};
type License={id:string;url:string;title:string;allowed:boolean;conditions:string;channel:string;purpose:string;expires_at:string};
type AdminData={requests:RequestRow[];consents:{account_id:string;policy:string;version:string;accepted:boolean;recorded_at:string}[];
 log:{actor_id:string;target:string;purpose:string;outcome:string;request_id:string;created_at:string}[]};
function Requests({items,refresh}:{items:RequestRow[];refresh:()=>void}){
 return <section><h2>처리 내역</h2>{!items.length&&<p>접수된 요청이 없어요.</p>}
 {items.map(r=><article key={r.id}>
  <h3>{kinds[r.kind]} · {states[r.state]}</h3><p>{date(r.created_at)} {r.account}</p><p>{r.message}</p>
  {r.response&&<p>답변 · {r.response}</p>}
  {r.account&&['received','reviewing'].includes(r.state)&&<ActionForm secondary button="처리 기록" onDone={refresh}
    run={f=>api(adminPath+'privacy/'+r.id,{version:r.version,...Object.fromEntries(f)})}>
    <Select label="처리 상태" name="state" options={{reviewing:'검토 중',answered:'답변 완료',denied:'거절'}}/>
    <Area name="response" label="조치 결과와 사유 · 답변 등록만으로 데이터가 삭제되지 않습니다." required/>
  </ActionForm>}
 </article>)}</section>;
}
function Current(){return <Field label="현재 비밀번호" type="password" name="current" required/>}
export function Privacy({socialOnly,recentSocialAuth}:{socialOnly?:boolean;recentSocialAuth?:boolean}={}){
 const confirmation=socialOnly?<p>{recentSocialAuth?'소셜 계정을 다시 확인했어요. 5분 안에 요청해 주세요.':<a href="#social-security">소셜 계정을 다시 확인한 후 요청해 주세요.</a>}</p>:<Current/>;
 const [kind,select]=useState('access');
 return <details><summary>개인정보 관리 및 콘텐츠 이용 동의</summary>
 <View<{requests:RequestRow[];reviews:License[]}> path="/privacy">{(data,refresh)=><>
  <ActionForm button="요청 접수" onDone={()=>{select('access');refresh()}} run={f=>api('/privacy/requests',Object.fromEntries(f))}>
   <Select name="kind" options={kinds} label="요청 유형" onChange={select} value={kind}/>
   <Area name="message" label="요청 내용 · 민감정보를 적지 마세요." required/>
   {['delete','export'].includes(kind)&&confirmation}
  </ActionForm>
  <Requests items={data.requests} refresh={refresh}/>
  <ActionForm secondary button="내 정보 내려받기" run={async f=>{
    const result=await api('/privacy/export',{current:f.get('current')});
    saveBlob(new Blob([JSON.stringify(result,null,2)],{type:'application/json'}),'my-stampee.json');
  }}>
   <p>계정, 프로필, 동의, 신청, 승인 리뷰와 보상 내역을 JSON 파일로 받습니다.</p>{confirmation}
  </ActionForm>
  {data.reviews.map(r=><section key={r.id}><h2>{r.title}</h2><p>{r.url}</p>
   {!r.allowed && publicPost(r.url) && <ActionForm secondary button="연관 콘텐츠에 공개" onDone={refresh}
     run={f=>api('/reviewer/usage/'+r.id,{scope:'campaign-link',allowed:true,agree:f.has('agree'),expires:f.get('expires')})}>
     <p>같은 제품이나 매장의 체험단 상세에 대표 리뷰 링크와 제출일, 채널이 표시됩니다. 링크를 열면 작성자의 공개 프로필이 보일 수 있어요. 여기서 언제든 철회할 수 있어요.</p>
     <Field name="expires" label="공개 종료일 (한국 시각 오전 9시)" type="date" required/>
     <Check name="agree" text="이 리뷰 링크를 방문자에게 공개하는 데 동의합니다 (선택)" required/>
   </ActionForm>}
   <ActionForm secondary button={r.allowed?'동의 철회':'이용 동의 저장'} onDone={refresh} run={f=>api('/reviewer/usage/'+r.id,{...Object.fromEntries(f),allowed:!r.allowed})}>
    {r.allowed?<p>{r.purpose} · {r.channel} · {date(r.expires_at)}까지 · {r.conditions}</p>:<>
     <p>콘텐츠 재사용은 선택 사항입니다. 언제든 철회할 수 있어요.</p>
     <Field name="purpose" label="허용 목적" required/><Field name="channel" label="허용 채널" required/>
     <Field name="expires" label="종료일 (한국 시각 오전 9시 종료)" type="date" required/>
     <Area name="conditions" label="이용 및 종료 조건" required/><Check name="agree" text="위 범위 내에서만 2차 활용을 허용합니다." required/>
    </>}
   </ActionForm>
  </section>)}
 </>}</View></details>;
}
export function PrivacyAdmin(){
 return <View<AdminData> path={adminPath+'privacy'}>{(d,refresh)=><>
  <h1>개인정보 요청 관리</h1>
  <Requests items={d.requests} refresh={refresh}/>
  <details><summary>동의 이력 · 최근 200건</summary>{d.consents.map((e,i)=><p key={i}>{date(e.recorded_at)} · {e.account_id} · {e.policy} · {e.version} · {e.accepted?'동의':'미동의 또는 철회'}</p>)}</details>
  <details><summary>접근 감사 로그 · 최근 200건</summary>{d.log.map((e,i)=><article key={i}>
   <strong>{e.purpose} · {e.outcome}</strong><p>{date(e.created_at)} · 담당 {e.actor_id||'미확인'} · 대상 {e.target} · 요청 {e.request_id}</p></article>)}</details>
 </>}</View>;
}

const retention=adminPath+'retention';
const categories:Record<string,string>={unverified:'미인증 가입',withdrawn:'탈퇴',shipping:'배송',support:'고객지원',disputes:'분쟁',campaigns:'캠페인',audit:'감사',orders:'주문',evidence:'사업자 증빙'};
type Rule={category:string;version:number;purpose:string;basis:string;condition:string;days:number;method:string;hold:boolean;approved_by:string};
function Retain({rule:r,refresh}:{rule:Rule;refresh:()=>void}){
 const [preview,set]=useState<{count:number;id:string;held:boolean}>();
 const post=(action:string,body?:object)=>api(retention,{action,category:r.category,version:r.version,...body});
 return <details><summary>{categories[r.category]} · v{r.version} · {r.approved_by?'시험 승인':'검토 전'} {r.hold&&'· 보존'}</summary>
 <p>{r.purpose} · {r.basis} · {r.days?r.days+'일':'기간 미정'} · {r.condition} · {r.method}</p>
 <ActionForm secondary button="새 보존 기준 저장" onDone={refresh} run={f=>post('draft',{...Object.fromEntries(f),days:Number(f.get('days')),hold:f.has('hold')})}>
  <Field name="purpose" label="수집 목적" value={r.purpose} required/><Field name="basis" label="근거" value={r.basis} required/>
  <Field name="days" type="number" label="가상 기간 (일)" value={r.days??undefined} required/>
  <Field name="condition" label="파기 조건" value={r.condition} required/><Check name="hold" text="예외 보존" checked={r.hold}/>
 </ActionForm>
 {r.days&&!r.approved_by&&<ActionForm secondary button="시험용 승인" onDone={refresh} run={()=>post('approve')}>{null}</ActionForm>}
 <ActionForm secondary button="파기 미리보기" run={async()=>set(await api(retention,{action:'preview',category:r.category,version:r.version}))}>{null}</ActionForm>
 {preview&&<p role="status">예상 대상 {preview.count}건 · {preview.held?'보존 중':r.method}</p>}
 {r.category==='evidence'&&<>
  {preview&&preview.count>0&&r.approved_by&&!r.hold&&<ActionForm secondary button="가상 증빙 파기" onDone={refresh} run={f=>post('execute',{id:preview.id,confirm:f.has('confirm')})}>
    <Check name="confirm" text="미첨부 가상 파일을 복구할 수 없음을 확인했습니다." required/></ActionForm>}
  <ActionForm secondary button="파일 보존 상태 적용" onDone={refresh} run={f=>post('hold',{id:f.get('id'),held:f.get('hold')==='yes'})}>
   <Field name="id" label="증빙 ID" required/><Select label="보존" name="hold" options={{yes:'보존',no:'보존 해제'}}/>
  </ActionForm>
  <ActionForm secondary button="파일 삭제 실패 건 재시도" onDone={refresh} run={()=>post('retry')}><Check name="confirm" text="이미 파기가 결정된 파일만 처리합니다." required/></ActionForm>
 </>}
 </details>;
}
export function RetentionAdmin(){
 if(managed)return <><h1>보존 및 파기</h1><p>보존 기간과 파기 절차 승인 전에는 실행할 수 없습니다.</p></>;
 return <View<Rule[]> path={retention}>{(rules,refresh)=><>
  <h1>보존 및 파기</h1><p>기간은 법률 검토 전입니다. 격리된 시험 환경의 미첨부 증빙만 명시적으로 파기할 수 있습니다.</p>
  {rules.map(r=><Retain key={r.category} rule={r} refresh={refresh}/>)}
 </>}</View>;
}
