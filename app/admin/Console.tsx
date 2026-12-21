import { SectionMenu } from '../components/SectionMenu';
import type { ReactNode } from 'react';
import { Link } from '../router';
import { DataState, useBusinessData } from '../business/model';
import Dashboard from './Dashboard';
import { SECTIONS, can, type ConsoleSession } from './model';

export interface ConsolePages {
 path:string; query:URLSearchParams; revision:number; refresh:()=>void;
 legacy:{campaigns:ReactNode;reviewers:ReactNode;business:ReactNode};
 extra?:Record<string,(session:ConsoleSession)=>ReactNode>;
}
export function sectionFor(path:string,query:URLSearchParams){
 if(path==='/admin'&&query.get('campaign'))return '/admin/campaigns';
 return SECTIONS.find(s=>s.path===path)?.path??'/admin';
}
export default function AdminConsole({path,query,revision,refresh,legacy,extra={}}:ConsolePages){
 const session=useBusinessData<ConsoleSession>('/admin/console/session',revision);
 const current=sectionFor(path,query);
 const pages:Record<string,(s:ConsoleSession)=>ReactNode>={
  '/admin':()=><Dashboard query={query} revision={revision}/>,
  '/admin/campaigns':()=>legacy.campaigns,
  '/admin/reviewers':()=><><h1 className="h1">리뷰어 운영</h1>{legacy.reviewers}</>,
  '/admin/business':()=><><h1 className="h1">사업자 운영</h1>{legacy.business}</>,
  ...extra,
 };
 return <DataState state={session} retry={refresh}>{s=>{
  const visible=SECTIONS.filter(section=>pages[section.path]&&can(s,...section.any)
    &&(!section.superOnly||s.roles.some(role=>role.id==='SUPER_ADMIN')));
  const groups=[...new Set(visible.map(v=>v.group))];
  const allowed=visible.some(v=>v.path===current);
  return <div className="ac">
   <SectionMenu className="ac-side" label="관리자 메뉴" current={visible.find(v=>v.path===current)?.label}>
    <p className="ac-who"><strong>{s.nickname}</strong><span>{s.roles.map(r=>r.name).join(', ')||'역할 없음'}</span></p>
    {groups.map(group=><div key={group}><p className="ac-group">{group}</p>
     <ul>{visible.filter(v=>v.group===group).map(v=><li key={v.path}>
      <Link to={v.path} aria-current={v.path===current?'page':undefined}>{v.label}</Link></li>)}</ul></div>)}
   </SectionMenu>
   <div className="ac-main">{allowed?pages[current](s):<p role="alert">이 메뉴를 볼 권한이 없어요. 필요한 권한은 최고 관리자에게 요청해 주세요.</p>}</div>
  </div>;
 }}</DataState>;
}
