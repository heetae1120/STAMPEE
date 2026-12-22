import {useState} from 'react';
import {Status} from '../components/system';
import {managed} from '../auth/managed';
declare const __STAMPY_PHASE02__: boolean;
import {Link,useLocation} from '../router';
import {api,channels} from '../phase02/model';
import {ActionForm,Area,Field,Select} from '../phase02/forms';
import {View,adminPath,date,policyUrl,type Doc} from './Common';

const impacts:Record<string,string>={notice:'개정 안내',reconsent:'필수 재동의',preserve:'기존 계약 보존',optional:'선택 동의'};
const states:Record<string,string>={draft:'초안',approved:'승인',published:'게시'};
export default function Policies(){
 const {query}=useLocation(),name=query.get('policy'),version=query.get('version');
 return <div className="wrap policy-flow policy-public">
  <h1>약관 및 운영 정책</h1>{!managed&&<p>개발용 문안입니다. 법률 검토와 실제 운영 기준 확정 전입니다.</p>}
  {!__STAMPY_PHASE02__?<p>가상 체험 전용 데모입니다. 개인정보를 입력하지 마세요. 회원 서비스의 동의 내역은 회원용 사이트에서 확인해 주세요.</p>:
   <View<{current:Doc[];history:Doc[]}> path="/policies">{d=>{
    const doc=(version?d.history:d.current).find(p=>p.policy===name&&(!version||p.version===version));
    return <>{name&&(doc?<section>
     <h2>{doc.title}</h2><p>{doc.version} · {doc.effective_on} 시행 · {impacts[doc.impact]}</p>
     <p className="policy-copy">{doc.body}</p>
     {d.history.filter(p=>p.policy===name&&p.version!==doc.version).map(p=><p key={p.version}><Link to={policyUrl(p.policy,p.version)}>{p.version} · {p.effective_on} 시행</Link></p>)}
    </section>:<p>해당 버전을 찾지 못했어요.</p>)}
    <section><h2>현행 문서</h2>{!d.current.length&&<p>공개된 문서가 없습니다.</p>}<ul className="ui-rows">{d.current.map(p=><li key={p.policy}><Link to={policyUrl(p.policy)}>{p.title}</Link><small>{p.version}</small></li>)}</ul></section></>;
   }}</View>}
  <Link to="/faq">고객지원 및 자주 묻는 질문</Link>
 </div>;
}
type Entry={state:'draft'|'returned'|'approved';revision:number;content:string;reference:string;reason:string;recorded_at:string;actor_id:string};
type Topic={topic:string;title:string;guide:string;history:Entry[]};
type Managed=Doc&{revision:number;requirements:string[];decisions:Record<string,number>|null;scheduled:boolean;status:string;reason:string;audience:string;effective:string;created_at:string;approved_by:string};
type BetaDraft=Pick<Doc,'policy'|'title'|'body'>;
type Rule={channel:keyof typeof channels;version:number;enabled:boolean;guidance:string;mission_type:string};
const path=adminPath+'policies';
const labels={draft:'검토 대기',returned:'보완 필요',approved:'승인'};
function Decisions({book,publish,refresh}:{book:Topic[];publish:boolean;refresh:()=>void}){
 return <section className="ac-policy-book"><h2>운영 기준 검토</h2>
  <p>승인 {book.filter(t=>t.history[0]?.state==='approved').length} / {book.length} · 내부 검토 기록입니다. 별도로 약관을 게시해야 회원에게 표시됩니다.</p>
  <p>증빙 문서의 관리 번호만 기록하세요. 비밀키, 개인 연락처와 서류 원문은 입력하지 마세요.</p>
  {book.map(t=>{
    const row=t.history[0],revision=row?.revision??0;
    const save=(f:FormData)=>api(path+'/decisions',{topic:t.topic,revision,...Object.fromEntries(f)});
    return <details key={t.topic} data-decision={t.topic}>
      <summary>{t.title} · {row?labels[row.state]+' · '+revision+'차':'미작성'}</summary>
      <p>{t.guide}</p>
      {row&&<><p className="policy-copy">{row.content}</p><p>{row.reference} · {row.reason}</p></>}
      {publish&&row?.state==='draft'&&<ActionForm secondary button="검토 결과 저장" run={save} onDone={refresh}>
        <Select label="결정" name="action" options={{return:'보완 요청',approve:'기준 승인'}}/>
        <Field label="검토 사유" name="reason" required/>
      </ActionForm>}
      <ActionForm secondary button="운영 기준 초안 저장" run={save} onDone={refresh}>
        <input type="hidden" name="action" value="draft"/>
        <Area name="content" label="검토할 운영 기준" required value={row?.content}/>
        <Field name="reference" label="근거 문서 번호 (DOC-숫자)" required value={row?.reference}/>
        <Field name="reason" label="작성·수정 사유" required/>
      </ActionForm>
      {row&&<details><summary>작성 및 검토 이력</summary>{t.history.map(h=><div key={h.revision}>
        <p>{h.revision}차 · {labels[h.state]} · {date(h.recorded_at)} · 담당자 {h.actor_id.slice(0,8)}</p>
        <p>{h.reference} · {h.reason}</p><p className="policy-copy">{h.content}</p>
      </div>)}</details>}
    </details>;
  })}
 </section>;
}
export function PolicyAdmin({publish}:{publish:boolean}){
 const [filter,setFilter]=useState('');
 return <View<{book:Topic[];strict:boolean;policies:Managed[];rules:Rule[];betaDrafts?:BetaDraft[]}> path={path}>{(d,refresh)=><>
  <h1>정책 문서 및 버전 관리</h1><p>게시 전 사업자 정보, 개인정보 처리 범위, 시행일과 승인 근거를 확인하세요. 가입에 필요한 서비스·개인정보·마케팅 문서는 각각 등록합니다.</p>
  <Decisions book={d.book} publish={publish} refresh={refresh}/>
  {d.betaDrafts&&<section className="ac-beta-drafts"><h2>비공개 베타 검토용 초안</h2>
   <p>이중 대괄호 부분은 운영자가 결정해야 해요. 새 버전으로 저장한 뒤 문서 이력에서 수정하세요. 초안은 회원에게 공개되지 않아요.</p>
   {d.betaDrafts.map(p=><details key={p.policy} data-template={p.policy}>
     <summary>{p.title}</summary>
     <ActionForm secondary button="새 검토 초안 저장" onDone={refresh} run={f=>api(path,{
       ...Object.fromEntries(f),policy:p.policy,action:'draft',fromBetaTemplate:true
     })}>
       <Field name="title" label="제목" value={p.title} required/>
       <Field name="version" label="새 버전 (영문·숫자·밑줄·하이픈)" required/>
       <label>검토 문안<textarea name="body" rows={12} defaultValue={p.body} required/></label>
       <Field name="reason" label="변경 사유" required/>
       <Select name="impact" label="변경 영향" options={p.policy==='marketing'?{optional:'선택 동의'}:{notice:'개정 안내',reconsent:'필수 재동의',preserve:'기존 계약 보존'}}/>
       <Field name="effective" type="date" label="검토 중인 시행 예정일" required/>
     </ActionForm>
   </details>)}
  </section>}
  <section><h2>광고 및 리뷰 채널 기준</h2>
   {d.rules.map(r=><details key={r.channel}><summary>{channels[r.channel]} · v{r.version} · {r.enabled?'허용':'중지'}</summary>
    <p>{r.guidance}</p>
    {publish&&<ActionForm secondary button="채널 기준 승인" onDone={refresh} run={f=>api(adminPath+'channels',{channel:r.channel,version:r.version,mission:f.get('mission'),enabled:f.get('mission')==='experience',guidance:f.get('guidance')})}>
     <Select label="허용 미션" name="mission" options={{none:'모집 중지',experience:'솔직한 체험 콘텐츠'}} value={r.enabled?r.mission_type:'none'}/>
     <Area name="guidance" label="채널별 협찬·보상 표시 안내" required value={r.guidance}/>
    </ActionForm>}
   </details>)}
  </section>
  <section><h2>문서 이력</h2>
   <Select name="filterPolicy" label="문서 종류" value={filter} onChange={setFilter}
     options={{'':'전체 문서',...Object.fromEntries(d.policies.slice().reverse().map(p=>[p.policy,p.title]))}}/>
   {d.policies.filter(p=>!filter||filter===p.policy).map(p=><details key={p.policy+':'+p.version} data-policy={p.policy} data-version={p.version}>

    <summary>{p.title} · {p.version} · {p.scheduled?'시행 예정':states[p.status]}</summary>
    <p>{p.policy} · {p.audience} · 작성 {date(p.created_at)} · 시행 {p.effective} · 이전 {p.previous||'없음'}</p>
    <p>{impacts[p.impact]} · {p.reason} · 승인자 {p.approved_by||'없음'}</p>
    <p className="policy-copy">{p.body}</p>
    <p>관련 운영 기준</p>
    {d.book.filter(t=>p.requirements.includes(t.topic)).map(t=>{
      const r=t.history[0],bound=p.decisions?.[t.topic];
      return <p key={t.topic}>{t.title} {bound&&' · 검토 당시 '+bound+'차 '}
        <Status tone={r?.state==='approved'&&(!bound||r.revision===bound)?'ok':'warn'}>
          {r?labels[r.state]+' · '+r.revision+'차':'미작성'}
        </Status></p>;
    })}
    {publish&&p.status!=='published'&&<ActionForm secondary button={p.status==='draft'?'초안 승인':'개정 게시'} onDone={refresh}
      run={f=>api(path,{action:p.status==='draft'?'approve':'publish',policy:p.policy,version:p.version,
        revision:p.revision,bindDecisions:d.strict||f.has('bind'),
        expectedDecisions:Object.fromEntries(d.book.map(t=>[t.topic,t.history[0]?.revision??0]))})}>
      {p.status==='draft'&&(d.strict?<p>관련 운영 기준을 모두 승인한 뒤 다른 담당자가 이 초안을 승인하세요.</p>:
        <label className="policy-check"><input type="checkbox" name="bind" defaultChecked/>관련 기준의 승인 차수 고정 (실습에서만 생략 가능)</label>)}
    </ActionForm>}
    {p.status!=='approved'&&<ActionForm secondary button="초안 저장" onDone={refresh} run={f=>api(path,{action:'draft',policy:p.policy,revision:p.version===f.get('version')?p.revision:0,...Object.fromEntries(f)})}>
     <Field label="제목" name="title" value={p.title} required/><Field label="버전" name="version" value={p.status==='draft'?p.version:''} required/>
     <Area name="body" label="본문" value={p.body} required/><Field name="reason" label="변경 사유" value={p.status==='draft'?p.reason:''} required/>
     <Select label="변경 영향" name="impact" options={p.policy==='marketing'?{optional:'선택 동의'}:{notice:'개정 안내',preserve:'기존 계약 보존',reconsent:'필수 재동의'}} value={p.impact}/>
     <Field name="effective" type="date" label="시행일" value={p.status==='draft'?p.effective:''} required/>
    </ActionForm>}
   </details>)}
  </section>
 </>}</View>;
}
