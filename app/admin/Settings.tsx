import {topics,stages,transitions} from '../data/decisions';
import {Choice} from './ui';
import { displayTime } from '../phase02/model';
import { DataState, useBusinessData } from '../business/model';
import { can, send, type ConsoleSession } from './model';
import { Check, ConsoleForm, Disclosure, Input, TextArea } from './ui';

interface Decision {topic:keyof typeof topics;state:keyof typeof stages;version:number;reference?:string;created_at:string;history:Decision[]}
const path='/admin/console/settings/decisions';
function Decisions({revision,refresh,session}:{revision:number;refresh:()=>void;session:ConsoleSession}){
 const data=useBusinessData<Decision[]>(path,revision);
 return <section className="ac-panel">
  <h2>출시 정책 결정</h2><p className="ac-note">승인 문서 번호와 진행 상태만 기록합니다. 가격·약관·운영 기능은 별도 적용해야 합니다.</p>
  <DataState state={data} retry={refresh}>{list=><ul className="ac-rows">{list.map(r=>{
    const options=Object.fromEntries(transitions[r.state].map(k=>[k,stages[k as keyof typeof stages]]));
    return <li key={r.topic+r.version}><div><strong>{topics[r.topic]}</strong> · {stages[r.state]} {r.reference}</div>
     <Disclosure summary="결정 이력" className="ac-more">
     {r.history.map(h=><p key={h.version}>{displayTime(h.created_at)} · {stages[h.state]} · {h.reference}</p>)}
     {can(session,'settings.manage')&&<ConsoleForm button="결정 기록" onDone={refresh} run={f=>send(path,{topic:r.topic,version:r.version,state:f.get('state'),reference:f.get('reference')})}>
      <Choice label="다음 상태" name="state" options={options} value={Object.keys(options)[0]}/>
      {'draft' in options&&<Input name="reference" label="초안 문서 번호 (DOC-숫자)" value={r.reference}/>}
     </ConsoleForm>}
     </Disclosure></li>;
  })}</ul>}</DataState>
 </section>;
}
interface Setting {key:string;label:string;type:'integer'|'boolean';min?:number;max?:number;value:number|boolean;version:number;updated_by:string|null;updated_at:string}
function History({k,revision}:{k:string;revision:number}){
 const rows=useBusinessData<{version:number;value:unknown;reason:string;actor_id:string|null;created_at:string}[]>('/admin/console/settings/'+k+'/history',revision);
 return <DataState state={rows}>{list=><ul className="ac-rows">{list.map(r=><li key={r.version}><span>버전 {r.version} · {String(r.value)} · {r.reason}</span>
  <span className="ac-note">{r.actor_id??'초기값'} · {displayTime(r.created_at)}</span></li>)}</ul>}</DataState>;
}
export default function Settings({revision,refresh,session}:{revision:number;refresh:()=>void;session:ConsoleSession}){
 const data=useBusinessData<Setting[]>('/admin/console/settings',revision);
 const value=(s:Setting)=>s.type==='boolean'?(s.value?'켜짐':'꺼짐'):String(s.value);
 return <>
  <h1 className="h1">운영 설정</h1>
  <p className="muted">정해진 항목만 바꿀 수 있어요. 바꿀 때마다 사유와 버전이 남아요.</p>
  {__HOSTED__&&<Decisions revision={revision} refresh={refresh} session={session}/>}
  <DataState state={data} retry={refresh}>{rows=><section className="ac-panel"><ul className="ac-rows ac-inbox">{rows.map(s=><li key={s.key+':'+s.version} data-setting={s.key}>
   <div className="ac-inbox-main"><p className="ac-inbox-title">{s.label} · {value(s)}</p>
    <p className="ac-note">{s.key} · 버전 {s.version}{s.updated_by?' · '+s.updated_by:''} · {displayTime(s.updated_at)}</p></div>
   {can(session,'settings.manage')&&<Disclosure className="ac-more" summary="변경">
    <ConsoleForm button="설정 저장" onDone={refresh} confirm="운영 설정을 바꿀까요?" run={f=>send('/admin/console/settings/'+s.key,{version:s.version,reason:f.get('reason'),
     value:s.type==='boolean'?f.has('value'):Number(f.get('value'))},'PATCH')}>
     {s.type==='boolean'?<Check label="켜기" name="value" checked={Boolean(s.value)}/>
      :<div className="ac-fields"><Input label={'값 ('+s.min+'~'+s.max+')'} name="value" type="number" min={s.min} max={s.max} value={Number(s.value)} required/></div>}
     <TextArea label="변경 사유" name="reason" required/>
    </ConsoleForm></Disclosure>}
   <Disclosure className="ac-more" summary="변경 기록"><History k={s.key} revision={revision}/></Disclosure>
  </li>)}</ul></section>}</DataState>
 </>;
}
