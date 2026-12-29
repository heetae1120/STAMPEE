import {useState} from 'react';
import {Link} from '../router';
import {DataState,useBusinessData} from '../business/model';
import {PageHead,StateView,Tabs} from '../components/system';
import {api,displayTime} from '../phase02/model';
import {ActionForm,Field} from '../phase02/forms';
import {mediaNames} from '../data/creator-tiers';
import {premierStates,type Qualification} from '../reviewer/Membership';
import type {PageContext} from './pages';

type Row=Qualification&{nickname:string};
type Page={page:number;hasMore:boolean;rows:Row[]};
function Review({row,done}:{row:Row;done:()=>void}){
 const [action,setAction]=useState('');
 const waiting=row.status==='pending',canRevoke=row.status==='approved';
 return <li>
   <div className="ac-inbox-main"><strong>{row.nickname} · {mediaNames[row.channel]}</strong>
     <p>신청 {displayTime(row.requestedAt)}{row.decidedAt&&' · 처리 '+displayTime(row.decidedAt)}</p>
     <p><a target="_blank" rel="noopener noreferrer" href={row.url}>{decodeURI(row.url)} ↗</a></p>
     {row.code&&<p>채널 소개란에서 확인할 문구　<code>{row.code}</code></p>}
     {row.reason&&<p>안내 사유 · {row.reason}</p>}
   </div>
   {(waiting||canRevoke)&&<div className="ac-inbox-main">
     {!action?<div className="rv-actions">
       {waiting&&<button className="btn btn-sm" onClick={()=>setAction('approved')}>승인 검토</button>}
       <button className="btn btn-sm" onClick={()=>setAction(waiting?'rejected':'revoked')}>{waiting?'반려':'자격 해제'}</button>
     </div>:<ActionForm secondary button={action==='approved'?'승인 확정':waiting?'반려 확정':'자격 해제 확정'}
       run={f=>api('/admin/reviewer-premier/'+row.id,{status:action,verified:f.has('verified'),reason:f.get('reason')},'PATCH')} onDone={done}>
       {action==='approved'&&<label><input type="checkbox" required name="verified"/> 공개 채널의 확인 문구와 소유 관계, 활동 내역 및 중복 신청 여부를 확인했습니다.</label>}
       <Field name="reason" label="회원에게 표시할 사유 (개인정보 제외, 300자 이내)" required/>
       <button className="btn btn-sm" type="button" onClick={()=>setAction('')}>취소</button>
     </ActionForm>}
   </div>}
 </li>;
}
export default function Premier({query,revision,refresh}:PageContext){
 const status=Object.keys(premierStates).find(k=>k===query.get('status'))??'pending';
 const page=Math.max(1,Math.trunc(Number(query.get('page')))||1);
 const to=(s:string,p=1)=>'/admin/premier?status='+s+'&page='+p;
 const state=useBusinessData<Page>('/admin/reviewer-premier?status='+status+'&page='+page,revision);
 return <>
   <PageHead title="프리미어 심사" actions={<button type="button" className="btn btn-sm" onClick={refresh}>새로고침</button>}>
     채널의 공개 소개란과 신청 문구를 대조하세요. 동일 채널이 여러 주소를 사용하는 경우에도 한 계정만 승인하세요.
   </PageHead>
   <Tabs label="심사 상태" items={Object.entries(premierStates).map(([s,label])=>({to:to(s),label}))} current={url=>url===to(status)}/>
   <DataState state={state} retry={refresh}>{d=><>
     {d.rows.length?<ul className="ac-rows ac-premier">{d.rows.map(row=><Review key={row.id+row.status} row={row} done={refresh}/>)}</ul>:
       <StateView compact title="이 상태에 해당하는 채널이 없어요"/>}
     {(d.page>1||d.hasMore)&&<nav className="rv-actions" aria-label="심사 목록 페이지">
       {d.page>1&&<Link to={to(status,d.page-1)}>이전</Link>}
       {d.hasMore&&<Link to={to(status,d.page+1)}>다음</Link>}
     </nav>}
   </>}</DataState>
 </>;
}
