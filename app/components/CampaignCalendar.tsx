import { useId, useState } from 'react';

type Period = { start: string; end?: string; label: string; color: string };
export interface Schedule {
  start: string; end: string; announce: string; due: string;
  visitStart?: string; visitEnd?: string; excluded?: number[];
}

// Inputs are calendar dates (YYYY-MM-DD) in the same zone as the detail summary.
// UTC is used only for arithmetic, so DST cannot shift a date into another week.
const day = 86400000;
function weeksOf(month: number) {
  const first = new Date(month);
  const offset = first.getUTCDay();
  const next = Date.UTC(first.getUTCFullYear(), first.getUTCMonth()+1, 1);
  return Array.from({ length: Math.ceil(((next-month)/day + offset)/7) }, (_, row) =>
    Array.from({ length: 7 }, (_, col) => new Date(month + (row*7+col-offset)*day).toISOString().slice(0,10)));
}
const monthOf = (date: string) => Date.parse(date.slice(0,7)+'-01');
export function CampaignCalendar({schedule}: {schedule: Schedule}) {
  const {start,end,announce,due,visitStart,visitEnd,excluded} = schedule;
  const id = useId();
  const [open,setOpen] = useState(true);
  const [month,setMonth] = useState(() => monthOf(start));
  const date = new Date(month);
  const periods: Period[] = [
    {start,end,label:'신청 기간',color:'apply'},
    {start:announce,label:'선정 발표',color:'announce'},
    ...(visitStart && visitEnd ? [{start:visitStart,end:visitEnd,label:'체험 기간',color:'visit'}] : []),
    {start:due,label:'리뷰 마감',color:'due'},
  ];
  const step = (n: number) => setMonth(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+n,1));
  const matches = (event: Period, iso: string, dow: number) =>
    event.start <= iso && iso <= (event.end ?? event.start) && !(event.color === 'visit' && excluded?.includes(dow));
  return <div className="campaign-calendar">
    <button type="button" className="cal-toggle" aria-controls={id} aria-expanded={open} onClick={()=>setOpen(!open)}>
      <svg width="17" height="17" viewBox="0 0 20 20" stroke="currentColor" fill="none" strokeWidth="1.6" aria-hidden="true">
        <rect x="2" y="4" width="16" height="14" rx="2"/><path d="M6 1v6m8-6v6M2 9h16"/>
      </svg>캘린더 {open?'닫기':'보기'}<span aria-hidden="true"/>
    </button>
    <div id={id} hidden={!open}>
      <div className="cal-nav">
        <button type="button" aria-label="이전 달" onClick={()=>step(-1)}>‹</button>
        <strong aria-live="polite">{date.toISOString().slice(0,7).replace('-','.')}</strong>
        <button type="button" aria-label="다음 달" onClick={()=>step(1)}>›</button>
      </div>
      <table aria-label="체험단 월별 일정">
        <thead><tr>{[...'일월화수목금토'].map(d=><th key={d} scope="col">{d}</th>)}</tr></thead>
        <tbody>{weeksOf(month).map(week => <tr key={week[0]}>
          {week.map((iso,i) => {
            const events = periods.filter(p=>matches(p,iso,i));
            const summary = events.map(p=>p.label).join(', ');
            return <td key={iso} className={monthOf(iso)===month?'':'cal-other'}>
              <time dateTime={iso} aria-label={iso+' '+summary} title={summary}
                className={iso===end?'cal-close':''}>{Number(iso.slice(-2))}</time>
              <div className="cal-marks" aria-hidden="true">
                {events.map(p=><span key={p.color} className={'cal-'+p.color}
                  data-first={!i || !matches(p,week[i-1],i-1)} data-last={i===6 || !matches(p,week[i+1],i+1)}/>)}
              </div>
            </td>;
          })}
        </tr>)}</tbody>
      </table>
      <div className="cal-key">{periods.map(p=>
        <button key={p.color} type="button" onClick={()=>setMonth(monthOf(p.start))}
          aria-label={p.label+' '+p.start+' 달로 이동'}><i className={'cal-'+p.color}/>{p.label}</button>
      )}</div>
    </div>
  </div>;
}
