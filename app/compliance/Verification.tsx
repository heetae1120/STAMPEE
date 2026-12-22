import {managed,practiceName,freeRecruitment} from '../auth/managed';
import {useState} from 'react';
import {ActionForm,Area,Field,Select} from '../phase02/forms';
import {api,displayTime,LocalError} from '../phase02/model';
import {Link} from '../router';
import {Status} from '../components/system';
import {View,Check,adminPath,date,saveBlob,type Doc} from './Common';

const base='/business/verification',review=adminPath+'verification/';
const states:Record<string,string>={not_started:'미신청',draft:'작성 중',submitted:'신청 완료',under_review:'검토 중',needs_revision:'보완 요청',verified:'인증 승인',rejected:'반려',suspended:'효력 정지',reverification_required:'재인증 필요',revoked:'인증 취소'};
const actions:Record<string,string>={save:'초안 저장',change:'승인 정보 변경',submit:'신청',start:'검토 시작',revise:'보완 요청',approve:'승인',reject:'반려',recheck:'재인증 요청',suspend:'효력 정지',revoke:'인증 취소',note:'내부 메모',resolve:'참여자 보호 검토 완료'};
const available:Record<string,string[]>={submitted:['start'],under_review:['revise','approve','reject'],verified:['recheck','suspend','revoke'],suspended:['recheck','revoke'],revoked:['recheck'],reverification_required:['revoke']};
const types:Record<string,string>={individual:'개인사업자',company:'법인'};
const fields:Record<string,string>={number:'사업자등록번호',name:'상호명',representative:'대표자명',address:'사업장 주소',industry:'업태',category:'종목',contact:'담당자명',email:'담당자 이메일',phone:'담당자 연락처',authority:'조직 운영 권한과 근거',opened:'개업일 (선택)'};
const purposes:Record<string,string>={certificate:'사업자등록증',authority:'운영 권한 증빙'};
type Evidence={id:string;purpose:string;created_at:string;size_bytes:number;held:boolean};
const lookupLabels:Record<string,string>={active:'계속 사업',match:'일치',paused:'휴업',closed:'폐업',mismatch:'불일치',unknown:'확인 불가',timeout:'시간 초과',unavailable:'조회 장애'};
type Detail={currentConsent:string;impact:{campaigns:number;applications:number};
 approvals:{revision:number;recorded_at:string;consent_version:string;status_checked:boolean;identity_checked:boolean}[];
 organization_id:string;state:string;version:number;revision:number;review_open:boolean;claims:string[];policy:Doc;
 versions:{info:Record<string,string>;files:string[];revision:number;consent_at:string;consent_version:string}[];
 history:{action:string;message:string;created_at:string;actor_id?:string;revision:number}[];files:Evidence[];
 provider:string;matches:{organization_id:string}[];checks:{provider:string;operation:string;result:string;revision:number;checked_at:string}[];events:{action:string;actor_id:string;created_at:string}[]};
const fileLabel=(f:Evidence)=>purposes[f.purpose]+' · '+date(f.created_at)+' · '+Math.ceil(f.size_bytes/1024)+' KB';
async function download(id:string){
 const path='/evidence/'+id;
 const {token}=await api<{token:string}>(path+'/ticket',{});
 const res=await fetch('/api/v1'+path+'/download',{method:'POST',headers:{'X-Stampy':'1','Content-Type':'application/json'},body:JSON.stringify({token})});
 if(!res.ok)throw new LocalError(res.status,'권한과 만료 시간을 확인해 주세요.',{});
 saveBlob(await res.blob(),'evidence.jpg');
}
function Records({data:d,admin=false}:{data:Detail;admin?:boolean}){
 return <>
   <section><h2>신청서와 증빙</h2>
    {d.versions.map((v,i)=><details key={v.revision} open={i===0}>
     <summary>{v.revision}차 · {v.info.name} · {v.consent_at?'제출 및 동의 '+v.consent_version+' · '+date(v.consent_at):'초안'}</summary>
     <p>{types[v.info.type]}</p>
     {Object.entries(fields).map(([k,name])=><p key={k}><strong>{name}</strong> {v.info[k]||'미입력'} {d.versions[i+1]&&v.info[k]!==d.versions[i+1].info[k]&&<Status tone="info">변경</Status>}</p>)}
     {d.files.filter(f=>v.files.includes(f.id)).map(f=><ActionForm key={f.id} button="증빙 다운로드" secondary run={()=>download(f.id)}>
       <p>{fileLabel(f)} {f.held&&'· 보존 중'}</p>{admin&&<small>보존 관리 ID · {f.id}</small>}
     </ActionForm>)}
    </details>)}
    {!d.versions.length&&<p>저장된 신청서가 없어요.</p>}
   </section>
   <section><h2>처리 이력</h2>{d.history.map((h,i)=><p key={i}>{displayTime(h.created_at)} · {h.revision}차 · {actions[h.action]} {h.message} {h.actor_id}</p>)}</section>
 </>;
}
async function upload(f:FormData){
 const file=f.get('proof') as File;
 if(file.size>2*1024*1024)throw new LocalError(413,'2 MiB 이하 파일을 선택하세요.',{});
 const data=await new Promise<string>((ok,fail)=>{
   const reader=new FileReader();reader.onload=()=>ok(String(reader.result).split(',')[1]);reader.onerror=fail;reader.readAsDataURL(file);
 });
 return api<Evidence>(base+'/files',{name:file.name,type:file.type,data,purpose:f.get('purpose')});
}
function Apply({data:d,refresh}:{data:Detail;refresh:()=>void}){
 const v=d.versions[0],info=v?.info;
 const [files,setFiles]=useState(d.files);
 return <>
 <section><h2>1. 비공개 증빙 준비</h2><p>모의 등록증을 준비하세요. 실제 등록증, 신분증, 주민등록번호를 올리지 마세요. PNG 또는 JPEG 한 장당 최대 2 MiB입니다.</p>
 <ActionForm button="증빙 올리기" secondary run={async f=>{
   const file=await upload(f);
   const latest=await api<Detail>(base);
   setFiles(latest.files.filter(x=>x.id===file.id||files.some(y=>y.id===x.id)));
 }}>
   <Select name="purpose" options={purposes} label="증빙 종류"/><label>파일 선택<input required type="file" name="proof" accept="image/jpeg,image/png"/></label>
 </ActionForm>
 {files.filter(f=>!d.versions.some(x=>x.files.includes(f.id))).map(f=><ActionForm key={f.id} button="미첨부 파일 삭제" secondary run={async()=>{
   await api(base+'/files/'+f.id+'/remove',{});setFiles(files.filter(x=>x.id!==f.id));
 }}><p>{fileLabel(f)}</p></ActionForm>)}
 </section>
 <section><h2>2. 사업자 정보</h2>
 <ActionForm button="신청서 저장" secondary={d.state==='draft'} run={f=>api(base+'/draft',{...Object.fromEntries(f),version:d.version,files:f.getAll('files'),recheck:f.has('recheck')})} onDone={refresh}>
   <div className="p2-grid"><Select label="유형" name="type" options={types} value={info?.type}/>
   {Object.entries(fields).map(([k,label])=><Field key={k} label={label} name={k} value={info?.[k]} required={k!=='opened'} type={k==='opened'?'date':k==='email'?'email':k==='phone'?'tel':'text'}/>)}</div>
   <fieldset><legend>이번 신청에 첨부할 증빙 · 최대 4개</legend>
    {!files.length&&<p>제출 전 등록증을 첨부하세요.</p>}
    {files.map(f=><label className="policy-check" key={f.id}><input type="checkbox" name="files" value={f.id} defaultChecked={v?.files.includes(f.id)||!d.files.some(x=>x.id===f.id)}/>{fileLabel(f)}</label>)}
   </fieldset>
   {d.state==='verified'&&<Check required name="recheck" text="저장 즉시 승인 효력이 중지되고 재검수가 필요합니다."/>}
 </ActionForm></section>
 </>;
}
export function Verification({owner,betaEvidence}:{owner?:boolean;betaEvidence?:boolean}){
 if((managed||practiceName==='beta')&&!(owner&&betaEvidence))return <><h1>사업자 인증</h1><p>증빙 접수 준비 중입니다. 브랜드 정보 등록과 캠페인 초안 작성은 가능합니다.</p><Link to="/account">브랜드 정보 관리</Link></>;
 return <><h1>사업자 인증</h1>
 {!owner?<p>조직 소유자만 신청과 증빙 관리를 할 수 있어요.</p>:<View<Detail> path={base}>{(d,refresh)=><>
  <section>
   <p>신청 단계 · {d.state==='verified'?'검수 완료':d.state==='submitted'||d.state==='under_review'?'검수 결과 대기':d.state==='draft'?'첨부 확인과 동의':'자료 준비'}</p>
   <Status tone={d.state==='verified'?'ok':'info'}>{states[d.state]}</Status>
   {document.querySelector('meta[name="stampy-journey"]')?
     <p>외부 조회 없이 관리자가 합성 자료를 수동 검수해요. 실제 서류 대신 이 PC의 <code>.stampy-local/{practiceName}/sample.png</code> 파일을 올리세요. {freeRecruitment?'인증을 마치면 무료 모집 검토를 요청할 수 있어요.':'승인 후에는 이 PC 안에서만 0원 쿠폰으로 모집을 연습할 수 있어요.'}</p>:
     managed&&!document.querySelector('meta[name="stampy-private-beta"]')?<p>제출 기준과 정보 처리 동의를 확인해 주세요. 사업자 인증과 모집 검토를 마친 뒤 무료 모집을 게시할 수 있어요.</p>:
     managed?<p>초대 베타에서는 승인된 가상 자료만 제출하세요. 운영자가 직접 검토하며 실제 사업자등록증은 받지 않아요.</p>:
     <p>가상 정보만 사용하는 수동 검수입니다. 승인해도 유료 모집을 구매하거나 실제로 공개할 수 없어요.</p>}
   {d.state==='needs_revision'&&<p>수정할 내용을 확인하고 신청서를 다시 저장한 뒤 최신 안내에 동의해 제출하세요.</p>}
   {d.state==='verified'&&<Link to="/business/campaigns">모집 관리로 이동</Link>}
   {d.history[0]?.message&&<p role="status">담당자 안내 · {d.history[0].message}</p>}
   <Link to="/business/inquiries">이미 등록된 조직이거나 검토가 필요한 경우 문의하기</Link>
  </section>
  {['not_started','draft','needs_revision','rejected','reverification_required','verified'].includes(d.state)&&<Apply data={d} refresh={refresh}/>}
  <Records data={d}/>
  {d.state==='draft'&&<section><h2>3. 저장된 {d.revision}차 신청서 제출</h2>
   <p>수정한 내용은 먼저 저장하세요. 위 신청서와 첨부 내역을 확인해 주세요.</p>
   <ActionForm button="인증 신청하기" onDone={refresh} run={f=>api(base+'/submit',{version:d.version,policy:d.policy.version,consent:f.has('consent')})}>
    <p>{d.policy.body}</p><Check name="consent" required text={'[필수] 사업자 정보 처리 동의 · '+d.policy.version}/>
   </ActionForm></section>}
 </>}</View>}</>;
}
type Queue={provider:string;items:{review_open:boolean;organization_id:string;state:string;name:string;ending:string;business_type:string;submitted_at:string;assignee:string;submissions:number;delayed:boolean}[]};
function QueueView(){
 const [filter,set]=useState<object>({});
 return <><ActionForm button="검수 검색" run={async f=>set(Object.fromEntries(f))}>
  <div className="p2-grid"><Field type="date" name="day" label="신청일"/><Select label="유형" name="type" options={{'':'전체',...types}}/>
   <Field name="name" label="상호명"/><Field name="number" label="사업자등록번호"/><Field name="assignee" label="담당자"/>
   <Select name="state" label="상태" options={{'':'전체',...states}}/></div><Check name="delayed" text="48시간 이상 지연"/><Check name="protection" text="참여자 보호 검토 필요"/>
 </ActionForm>
 <View<Queue> path={review+'search'} filter={filter}>{d=><section>
  <p>외부 조회 · {d.provider} · 수동 검수 필수</p>
  {!d.items.length&&<p>해당하는 신청이 없어요.</p>}
  {d.items.map(x=><article key={x.organization_id}>
   <Link to={'/admin/verification?id='+x.organization_id}>{x.name} · ***-**-*{x.ending} · {types[x.business_type]}</Link>
   <p>{states[x.state]} {x.review_open&&'· 보호 검토'} {x.delayed&&'· 지연'} · {date(x.submitted_at)} · {x.submissions}회 제출 · {x.assignee||'미배정'}</p>
  </article>)}
 </section>}</View></>;
}
export function VerificationAdmin({id}:{id:string|null}){
 const path=review+id;
 return <div className="policy-flow"><h1>사업자 인증 검수</h1>
  <p><Link to="/admin/verification">검수 목록</Link> · <Link to="/admin/inbox?kind=verification">작업함에서 담당자 배정</Link></p>
  {!id?<QueueView/>:<View<Detail> key={id} path={path}>{(d,refresh)=><>
   <section><h2>{states[d.state]} · {d.revision}차</h2>
   <p>중복 번호 확인 대상 {d.matches.length}개 조직 · 소유권과 조직 초대 여부를 확인하세요.</p>
   <p>진행·예약 모집 {d.impact.campaigns}건 · 해당 신청 기록 {d.impact.applications}건</p>
   {d.state==='under_review'&&d.versions[0]?.consent_version!==d.currentConsent&&
    <p role="alert">정보 처리 안내가 변경됐어요. 보완을 요청하고 새 동의를 받으세요.</p>}
   {d.approvals.map(a=><p key={a.revision}>{a.revision}차 수동 승인 · {date(a.recorded_at)} · 동의 {a.consent_version}
     {a.status_checked&&' · 상태 조회 확인'}{a.identity_checked&&' · 진위 조회 확인'}</p>)}
   {d.review_open&&<p>기존 참여자의 보상, 분쟁 및 진행 캠페인 검토 필요</p>}</section>
   <Records data={d} admin/>
   <section><h2>외부 조회 · {d.provider==='disabled'?'미설정':d.provider==='mock'?'모의 응답':'국세청'}</h2>
    <p>조회 결과만으로 운영 권한을 인증할 수 없어요. 휴업·폐업·불일치나 조회 오류가 있으면 다시 조회하거나 보완을 요청하세요.</p>
    {d.checks.map((c,i)=><p key={i}>{date(c.checked_at)} · {c.revision}차 · {c.provider==='mock'?'모의':'국세청'} · {c.operation==='status'?'사업 상태':'진위 확인'} · {lookupLabels[c.result.replace(/^mock_/,'')]||'확인 불가'}</p>)}
    {d.provider!=='disabled'&&['submitted','under_review','verified'].includes(d.state)&&<ActionForm secondary button="조회하기" onDone={refresh} run={f=>api(path+'/lookup',{operation:f.get('operation'),version:d.version})}>
     <Select name="operation" label="조회 항목" options={{status:'상태',validate:'진위'}}/></ActionForm>}
   </section>
   <section><h2>수동 검수</h2>
    <ActionForm button="검수 결과 저장" onDone={refresh} run={f=>api(path+'/decision',{...Object.fromEntries(f),version:d.version,revision:d.revision,certificate:f.has('certificate'),authority:f.has('authority'),duplicate:f.has('duplicate')})}>
     <Select label="처리" name="action" options={Object.fromEntries(['note',...(available[d.state]??[]),...(d.review_open?['resolve']:[])].map(k=>[k,actions[k]]))}/>
     {d.state==='under_review'&&<fieldset><legend>승인 시 필수 확인</legend>
      <Check name="certificate" text="이번 신청의 등록증을 내려받아 확인함"/><Check name="authority" text="담당자의 조직 운영 권한 확인"/><Check name="duplicate" text="중복과 기존 조직 소유권 확인"/>
     </fieldset>}
     <Area name="reason" label="처리 사유 · 내부 메모와 보호 검토 기록 외에는 신청자에게 표시됩니다." required/>
    </ActionForm></section>
    <details><summary>감사 로그</summary>{d.events.map((e,i)=><p key={i}>{date(e.created_at)} · {e.action} · {e.actor_id}</p>)}</details>
  </>}</View>}
 </div>;
}
