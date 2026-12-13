import { Link } from '../router';
import { displayTime, localTime } from '../phase02/model';
import { DataState, useBusinessData } from '../business/model';
import { can, send, type ConsoleSession } from './model';
import { Badge, Choice, ConsoleForm, Disclosure, Input, TextArea, kst } from './ui';

export type Block={type:'paragraph'|'heading';text:string}|{type:'list';items:string[]};
interface Entry {seo?:Record<string,string|boolean>;scheduled_for?:string;id:string;kind:string;slug:string;audience:string;title:string;status:string;version:number;published_version:number|null;
 published_at:string|null;publish_until:string|null;sort_order:number;updated_by:string;updated_at:string;body?:Block[];link_url?:string|null}
const kinds={notice:'공지',faq:'FAQ',banner:'배너',policy:'정책',guide:'검색 가이드'};
const audiences={all:'모두',reviewer:'리뷰어',business:'사업자'};
const statusNames:Record<string,string>={draft:'초안',published:'게시 중',archived:'보관'};

// Plain-text editing: a blank line separates blocks, "# " starts a heading and "- " lines form a list.
export function toBlocks(source:string):Block[]{
 return source.split(/\n\s*\n/).map(chunk=>chunk.trim()).filter(Boolean).map(chunk=>{
  const lines=chunk.split('\n').map(l=>l.trim());
  if(lines.every(l=>l.startsWith('- ')))return {type:'list',items:lines.map(l=>l.slice(2).trim())};
  if(lines.length===1&&lines[0].startsWith('# '))return {type:'heading',text:lines[0].slice(2).trim()};
  return {type:'paragraph',text:lines.join('\n')};
 });
}
const fromBlocks=(blocks:Block[]=[])=>blocks.map(b=>b.type==='list'?b.items.map(i=>'- '+i).join('\n'):b.type==='heading'?'# '+b.text:b.text).join('\n\n');
export function Blocks({blocks}:{blocks:Block[]}){
 return <>{blocks.map((b,i)=>b.type==='heading'?<h3 key={i}>{b.text}</h3>:b.type==='list'?<ul key={i}>{b.items.map((t,j)=><li key={j}>{t}</li>)}</ul>:<p key={i}>{b.text}</p>)}</>;
}
function body(f:FormData,version?:number){
 return {seo:{topic:f.get('topic'),target:f.get('target'),title:f.get('seoTitle'),summary:f.get('summary'),description:f.get('description'),
  image:f.get('image'),canonical:f.get('canonical'),index:f.get('index')==='on'},kind:f.get('kind'),slug:f.get('slug'),audience:f.get('audience'),title:f.get('title'),body:toBlocks(String(f.get('body')??'')),
  linkUrl:f.get('linkUrl')||null,sortOrder:Number(f.get('sortOrder')||0),publishUntil:f.get('publishUntil')?kst(String(f.get('publishUntil'))):null,version};
}
function Fields({entry}:{entry?:Entry}){
 return <>
  <div className="ac-fields">
   <Choice label="종류" name="kind" options={kinds} value={entry?.kind}/>
   <Choice label="대상" name="audience" options={audiences} value={entry?.audience}/>
   <Input label="주소 (영문 소문자·숫자·하이픈)" name="slug" value={entry?.slug} required/>
   <Input label="정렬 순서" name="sortOrder" type="number" value={entry?.sort_order??0}/>
   <Input label="링크 (https:// 또는 /경로)" name="linkUrl" value={entry?.link_url??''}/>
   <Input label="노출 종료 (KST, 선택)" name="publishUntil" type="datetime-local" value={entry?.publish_until?localTime(entry.publish_until):''}/>
  </div>
  <Input label="제목" name="title" value={entry?.title} required/>
  {__HOSTED__&&<details className="ac-more"><summary>검색 가이드 설정</summary>
   <p>종류에서 검색 가이드를 선택해 주세요. 지역·분류 소개는 공개 모집이 있는 목록에 연결돼요.</p>
   <Choice name="topic" label="주제" options={{guide:'이용 방법',reviewer:'리뷰어',business:'사업자',category:'분류',region:'지역',faq:'질문',policy:'정책 안내',service:'모집 상품',update:'업데이트'}} value={String(entry?.seo?.topic||'guide')}/>
   <Choice name="image" label="공유 이미지" options={{share:'스탬피와 도장',stamp:'보라색 스탬프'}} value={String(entry?.seo?.image||'share')}/>
   {Object.entries({target:'지역명 또는 분류 코드',summary:'요약',title:'검색 제목',description:'검색 설명',canonical:'대표 경로 (기본은 자기 주소)'}).map(([name,label])=>
     <Input key={name} label={label} name={name==='title'?'seoTitle':name} value={String(entry?.seo?.[name]||'')}/>)}
   <label><input name="index" type="checkbox" defaultChecked={!!entry?.seo?.index}/>검색 노출 허용</label>
  </details>}
  <TextArea label="본문 · 빈 줄로 문단 구분, '# '는 소제목, '- '는 목록. HTML은 쓸 수 없어요." name="body" rows={8} value={fromBlocks(entry?.body)} required/>
 </>;
}
function Editor({id,revision,refresh,session}:{id:string;revision:number;refresh:()=>void;session:ConsoleSession}){
 const data=useBusinessData<{entry:Entry&{body:Block[];published:{title:string;body:Block[]}|null};versions:{version:number;actor_id:string;created_at:string}[]}>('/admin/console/content/'+id,revision);
 return <DataState state={data} retry={refresh}>{({entry:e,versions})=><section className="ac-panel">
  <h2>{e.title}</h2>
  <p className="ac-note">{kinds[e.kind as keyof typeof kinds]} · {audiences[e.audience as keyof typeof audiences]} · {statusNames[e.status]} · 저장 버전 {e.version}
   {e.published_version?' · 게시 버전 '+e.published_version:''}</p>
  {e.published&&e.published_version!==e.version&&<p className="ac-note">게시 후 수정한 내용이 있어요. 다시 게시하기 전까지 방문자는 게시 버전을 봐요.</p>}
  {can(session,'cms.publish')&&e.status!=='archived'&&<div className="ac-filters">
   {__HOSTED__&&<ConsoleForm button="게시 예약" onDone={refresh} run={f=>send('/admin/console/content/'+id+'/publish',{version:e.version,schedule:kst(String(f.get('schedule')))})}>
    <Input label="게시 시각 (KST)" type="datetime-local" name="schedule" required/>
   </ConsoleForm>}
   {e.scheduled_for&&<p>게시 예약 {displayTime(e.scheduled_for)} · 수정 또는 게시 중단 시 취소</p>}
   <ConsoleForm primary button={e.status==='published'?'현재 버전 다시 게시':'게시'} onDone={refresh} confirm="이 버전을 게시할까요?"
    run={()=>send('/admin/console/content/'+id+'/publish',{version:e.version})}/>
   {(e.status==='published'||e.scheduled_for)&&<ConsoleForm button="게시 중단" onDone={refresh} run={()=>send('/admin/console/content/'+id+'/unpublish',{version:e.version})}/>}
   <ConsoleForm button="보관" onDone={refresh} confirm="보관하면 더 수정할 수 없어요. 보관할까요?" run={()=>send('/admin/console/content/'+id+'/archive',{version:e.version})}/>
  </div>}
  <h3>미리보기 (저장 버전)</h3><div className="ac-preview"><Blocks blocks={e.body}/></div>
  {can(session,'cms.edit')&&e.status!=='archived'&&<Disclosure className="ac-more" summary="수정">
   <ConsoleForm button="새 버전 저장" onDone={refresh} run={f=>send('/admin/console/content/'+id,body(f,e.version),'PATCH')}><Fields entry={e}/></ConsoleForm></Disclosure>}
  <Disclosure className="ac-more" summary="버전 기록"><ul className="ac-rows">{versions.map(v=><li key={v.version}><span>버전 {v.version}</span>
   <span className="ac-note">{v.actor_id} · {displayTime(v.created_at)}</span></li>)}</ul></Disclosure>
 </section>}</DataState>;
}
export default function Content({query,revision,refresh,session}:{query:URLSearchParams;revision:number;refresh:()=>void;session:ConsoleSession}){
 const kind=query.get('kind')??'', id=query.get('entry');
 const list=useBusinessData<Entry[]>('/admin/console/content'+(kind?'?kind='+kind:''),revision);
 const link=(next:Record<string,string>)=>'/admin/content?'+new URLSearchParams(Object.fromEntries(Object.entries({kind,...next}).filter(([,v])=>v)));
 return <>
  <div className="ac-head"><h1 className="h1">콘텐츠</h1>
   <nav className="ac-seg" aria-label="콘텐츠 종류">{Object.entries({'':'전체',...kinds}).map(([k,n])=>
    <Link key={k} to={link({kind:k})} aria-current={k===kind?'true':undefined}>{n}</Link>)}</nav></div>
  <p className="muted">공지·FAQ·배너·정책은 일반 글로만 작성해요. 게시하면 그 시점의 내용이 고정되고, 이후 수정은 다시 게시할 때 반영돼요.</p>
  <div className="ac-split"><div>
   <section className="ac-panel"><h2>목록</h2>
    <DataState state={list} retry={refresh}>{rows=>rows.length?<ul className="ac-rows">{rows.map(e=><li key={e.id}>
     <Link className="link" to={link({entry:e.id})}>{e.title}</Link>
     <span className="ac-note"><Badge tone={e.status==='published'?'ok':undefined}>{statusNames[e.status]}</Badge> {kinds[e.kind as keyof typeof kinds]} · {displayTime(e.updated_at)}</span></li>)}</ul>
     :<p className="muted">콘텐츠가 없어요.</p>}</DataState>
    {can(session,'cms.edit')&&<Disclosure className="ac-more" summary="새 콘텐츠"><ConsoleForm button="초안 저장" onDone={refresh}
     run={f=>send('/admin/console/content',body(f))}><Fields/></ConsoleForm></Disclosure>}
   </section></div>
   <div>{id?<Editor id={id} revision={revision} refresh={refresh} session={session}/>:<p className="muted">왼쪽에서 콘텐츠를 고르세요.</p>}</div>
  </div>
 </>;
}
