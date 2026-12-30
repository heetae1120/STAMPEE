import {useState} from 'react';
import {DataState,useBusinessData} from '../business/model';
import {Panel, Progress, Status} from '../components/system';
import {normalizeMedia, type MediaType} from '../data/creator-media';
import { SavedMedia } from './QuickProfile';
import {mediaNames, membershipTiers, scoreLimit} from '../data/creator-tiers';
import {ActionForm} from '../phase02/forms';
import {api, LocalError} from '../phase02/model';
import {Link} from '../router';
import type {ReviewerProfile} from './model';

export const premierStates={pending:'심사 대기',approved:'승인',rejected:'반려',revoked:'자격 해제'};
export type Qualification={id:string;channel:MediaType;url:string;status:keyof typeof premierStates;
  requestedAt:string;reason?:string;code?:string;decidedAt?:string};
type Tier={name:string;score:number;next:{name:string;remaining:number}|null};
type Data={month:string;previous:string;nextMonth:string;current:Tier;projected:Tier;
  applications:number;attendance:number;goals:{applications:number;attendance:number};checked:boolean;premier:Qualification[]};
type Props={profile:ReviewerProfile;revision:number;refresh:()=>void;compact?:boolean};
const media=Object.keys(mediaNames) as MediaType[];
const month=(d:string)=>Number(d.slice(5))+'월';

function Attendance({data,refresh}:{data:Data;refresh:()=>void}){
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 async function check(){
   if(busy)return;
   setBusy(true);setError('');
   try{await api('/reviewer/membership/attendance',{});refresh();}
   catch(e){setError(e instanceof LocalError?e.message:'출석 기록을 확인하지 못했어요. 다시 시도해 주세요.');}
   finally{setBusy(false);}
 }
 return <div className="rv-check-in">
   <button type="button" className="btn btn-sm" onClick={check} disabled={busy||data.checked}>
   {data.checked?'오늘 출석 완료':busy?'확인 중…':'오늘 출석하기'}</button>
   {error&&<p role="alert">{error}</p>}
 </div>;
}
function Pass({data:d,refresh,compact,profile}:Omit<Props,'revision'>&{data:Data}){
 const linked=media.filter(key=>profile.links.some(link=>link.type===key&&normalizeMedia(key,link.url)));
 const approved=d.premier.filter(g=>g.status==='approved');
 return <section className="rv-pass" aria-label="나의 멤버십 요약">
   <Link to="/my/membership" className="rv-pass-rank">
     <svg viewBox="0 0 88 88" width="76" height="76" aria-hidden="true">
       <g stroke="var(--ink)" strokeWidth="3" strokeLinejoin="round">
         <path fill="var(--pink)" d="M44 3 80 22V65L44 85 7 65V22Z"/>
         <path fill="var(--butter)" d="M44 11 73 27V60L44 76 14 60V27Z"/>
         <path fill="var(--ivory)" d="M44 18 52 34 69 38 55 50 59 66 44 57 28 66 32 49 19 38 36 34Z"/>
         <path fill="var(--grape)" d="M44 32 52 44 44 54 36 44Z"/>
       </g>
     </svg>
     <span>{month(d.month)} 멤버십<strong>{d.current.name}</strong></span>
   </Link>
   <div className="rv-pass-details">
     <div><span>이번 달 참여 점수</span><strong>{d.projected.score} / {scoreLimit}점</strong></div>
     <div><span>체험단 신청</span><strong>{d.applications} / {d.goals.applications}회</strong></div>
     <div><span>출석</span><strong>{d.attendance} / {d.goals.attendance}일</strong></div>
     <Attendance data={d} refresh={refresh}/>
   </div>
   {compact&&<SavedMedia profile={profile}/>}
   <div className="rv-pass-foot">
     {!compact&&<Link to="/my/media">미디어 연결 {linked.length} / {media.length} →</Link>}
     <Link to="/my/membership">{approved.length?approved.map(g=>mediaNames[g.channel]).join(' · ')+' 프리미어':'프리미어 심사 신청'} →</Link>
     {compact&&<Link to="/my/membership">등급 안내 →</Link>}
   </div>
 </section>;
}
function Proof({code}:{code:string}){
 const [hint,setHint]=useState('');
 const copy=async()=>{try{await navigator.clipboard.writeText(code);setHint('복사했어요.');}
   catch{setHint('확인 문구를 직접 선택해 복사해 주세요.');}};
 return <div className="rv-proof">
   <p>아래 문구를 채널의 공개 프로필 소개란에 넣어 주세요. 심사가 끝나면 지워도 돼요.</p>
   <div><code>{code}</code><button className="btn btn-sm" type="button" onClick={copy}>문구 복사</button><span role="status">{hint}</span></div>
 </div>;
}
function PremierRow({channel,profile,grant,refresh}:{channel:MediaType;profile:ReviewerProfile;grant?:Qualification;refresh:()=>void}){
 const links=profile.links.flatMap(l=>l.type===channel?normalizeMedia(channel,l.url)??[]:[]);
 const urls=[...new Set(links.map(l=>l.url))];
 const active=grant?.status==='approved',waiting=grant?.status==='pending';
 return <li>
   <div className="rv-qual-title"><h3>{mediaNames[channel]}</h3>
     {grant&&<Status tone={active?'ok':waiting?'info':'warn'}>{premierStates[grant.status]}</Status>}
     {grant&&<a className="link" href={grant.url} target="_blank" rel="noopener noreferrer">신청 채널 ↗</a>}
   </div>
   <div className="rv-qual-action">
     {grant?.reason&&<p>심사 결과 · {grant.reason}</p>}
     {active?<Link className="btn btn-sm" to={'/experiences?view=premier&premier='+channel}>전용 모집 보기</Link>:
       waiting&&grant.code?<Proof code={grant.code}/>:
       !urls.length?<Link to="/my/media" className="btn btn-sm">{mediaNames[channel]} 연결하기</Link>:
       profile.restricted?<p>활동 제한 중에는 심사를 신청할 수 없어요.</p>:
       <ActionForm secondary key={urls.join(',')} button={grant?'다시 심사 신청':'심사 신청'}
         run={f=>api('/reviewer/membership/premier',{channel,url:f.get('url')})} onDone={refresh}>
         {urls.length===1?<><input type="hidden" name="url" value={urls[0]}/>
            <a href={urls[0]} target="_blank" rel="noopener noreferrer">{links[0].name} ↗</a></>:
           <select aria-label={mediaNames[channel]+' 심사 채널'} name="url">{urls.map(url=><option key={url} value={url}>{decodeURI(url)}</option>)}</select>}
       </ActionForm>}
   </div>
 </li>;
}
export default function Membership({revision,refresh,compact,profile}:Props){
 const state=useBusinessData<Data>('/reviewer/membership',revision);
 return <DataState state={state} retry={refresh}>{d=><>
   {!compact&&<h1>나의 멤버십</h1>}
   <Pass data={d} refresh={refresh} compact={compact} profile={profile}/>
   {!compact&&<div className="rv-membership">
     <Panel title={month(d.nextMonth)+' 예상 등급 · '+d.projected.name}>
       <Progress label={month(d.month)+' 참여 점수'} value={d.projected.score} max={scoreLimit}/>
       <p>{d.projected.next?'다음 달 '+d.projected.next.name+'까지 리뷰 승인 '+d.projected.next.remaining+'건이 더 필요해요.':'다음 달 최고 등급 기준을 충족했어요.'}</p>
       <ol className="rv-tier-steps" aria-label="멤버십 등급별 참여 점수">{membershipTiers.map((tier,i)=>{
         const max=(membershipTiers[i+1]?.min??scoreLimit+1)-1;
         return <li key={tier.name} aria-current={tier.name===d.projected.name?'step':undefined}>
           <strong>{tier.name}</strong><span>{tier.min}{tier.min!==max?'–'+max:''}점</span>
         </li>;
       })}</ol>
       <p className="rv-help">매월 1일 한국 시간 기준으로 전월에 체험을 완료하고 리뷰를 승인받은 건을 집계해요. 건당 1점, 월 최대 {scoreLimit}점이며 취소 건은 제외해요.</p>
       <p className="rv-help">신청과 출석은 월간 활동 목표예요. 등급 점수, 누적 탐험가 레벨, 교환용 스탬프는 각각 따로 관리해요.</p>
     </Panel>
     <Panel title="프리미어 자격" action={<Link className="link" to="/experiences?view=premier">프리미어 체험단 →</Link>}>
       <p>일반 등급에 관계없이 미디어별로 한 계정씩 신청할 수 있어요. 신청 후 받은 문구를 채널 소개에 넣으면 운영자가 소유 여부와 콘텐츠를 확인해요.</p>
       <ul className="rv-qual-list">{media.map(channel=><PremierRow key={channel} channel={channel}
         profile={profile} grant={d.premier.find(g=>g.channel===channel)} refresh={refresh}/>)}</ul>
     </Panel>
   </div>}
 </>}</DataState>;
}
