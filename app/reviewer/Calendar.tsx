import { Link, navigate } from '../router';
import { displayTime } from '../phase02/model';
import { DataState, useBusinessData } from '../business/model';
import { datesInKst, week, type CalendarEvent } from './model';

const daytime=(day:string,delta:number)=>new Date(Date.parse(day+'T00:00:00Z')+delta*86400000).toISOString().slice(0,10);
const groups:Record<string,string>={recruit:'◷',announce:'◆',visit:'●',visit_request:'◌',visit_change:'↺',delivery:'▣',shipped:'▣',received:'✓',review:'✎',revision:'↺',completed:'★'};
function Events({rows}:{rows:CalendarEvent[]}){
 return rows.length?<ul className="rv-list">{rows.map(row=><li key={row.id} data-event={row.type}>
   <span className="rv-pill">{groups[row.type]} {row.name}</span> <Link to={'/my/calendar?event='+row.id}>{row.title}</Link>
   <p>{displayTime(row.at)} {row.conflict?'· 같은 시각에 다른 방문 일정이 있어요.':''}</p>
 </li>)}</ul>:<p>표시할 일정이 없어요.</p>;
}
export default function Calendar({query,revision,refresh}:{query:URLSearchParams;revision:number;refresh:()=>void}){
 const data=useBusinessData<CalendarEvent[]>('/reviewer/calendar',revision);
 const today=datesInKst(document.querySelector<HTMLMetaElement>('meta[name="stampy-journey"]')?.content??new Date().toISOString());
 const input=query.get('date')??today;
 const selected=/^20\d\d-\d\d-\d\d$/.test(input)&&Number.isFinite(Date.parse(input))?input:today;
 const view=query.get('view')==='week'?'week':'month';
 const month=selected.slice(0,7), start=month+'-01';
 const active=query.get('event');
 const base=view==='month'?daytime(start,-new Date(start).getUTCDay()):daytime(selected,-new Date(selected).getUTCDay());
 const days=Array.from({length:view==='week'?7:42},(_,i)=>daytime(base,i));
 function change(date:string,type=view){navigate('/my/calendar?'+new URLSearchParams({date,view:type}));}
 const adjacent=(direction:number)=>{
   if(view==='week')return daytime(selected,direction*7);
   const value=new Date(start);value.setUTCMonth(value.getUTCMonth()+direction);return value.toISOString().slice(0,10);
 };
 return <><h1>활동 캘린더</h1><div className="rv-actions">
    <button className="btn" onClick={()=>change(adjacent(-1))}>이전 {view==='week'?'주':'달'}</button>
    <strong>{view==='month'?month:days[0]+' ~ '+days[days.length-1]}</strong>
    <button className="btn" onClick={()=>change(adjacent(1))}>다음 {view==='week'?'주':'달'}</button>
    <button className="btn" onClick={()=>change(today)}>오늘</button>
    <button className="btn" aria-pressed={view==='month'} onClick={()=>change(selected,'month')}>월간</button>
    <button className="btn" aria-pressed={view==='week'} onClick={()=>change(selected,'week')}>주간</button>
 </div><DataState state={data} retry={refresh}>{rows=>{
   const event=rows.find(item=>item.id===active);
   return <>
     {event&&<section className="card p2-panel"><h2>{event.name} · {event.title}</h2>
       <p>{displayTime(event.at)} {event.conflict?'· 방문 시간이 겹쳐요.':''}</p><Link to={'/my/experiences/'+event.application_id}>해당 활동 열기</Link></section>}
     <div className="rv-calendar">{week.map(day=><strong key={day}>{day}</strong>)}
       {days.map(day=>{
         const matches=rows.filter(row=>datesInKst(row.at)===day);
         return <button type="button" key={day} aria-label={day+' 일정 '+matches.length+'건'} aria-pressed={day===selected}
           className={day.startsWith(month)?'':'rv-outside'} onClick={()=>change(day)}>{Number(day.slice(8))}
           <small>{matches.length>0?matches.length+'건':''}</small></button>;
       })}
     </div>
     <h2>{selected===today?'오늘의 일정':selected+' 일정'}</h2><Events rows={rows.filter(row=>datesInKst(row.at)===selected)}/>
     <h2>다가오는 일정</h2><Events rows={rows.filter(row=>datesInKst(row.at)>today).slice(0,12)}/>
     <h2>지난 일정</h2><Events rows={rows.filter(row=>datesInKst(row.at)<today).slice(-12).reverse()}/>
   </>;
 }}</DataState></>;
}
