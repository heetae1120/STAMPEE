import {useEffect,useRef,useState,type ReactNode} from 'react';
import {PageHead,Panel,Skeleton,StateView,Status} from '../components/system';
import {api,displayTime,LocalError} from '../phase02/model';
import {Link} from '../router';

const channels={any:'채널 자유',blog:'네이버 블로그',instagram:'인스타그램',youtube:'유튜브'};
const endpoint='/auth/trial-campaigns';
type Campaign={
  id:string;title:string;brand:string;place:string;benefit:string;mission:string;channel:keyof typeof channels;
  capacity:number;deadline:string;open:boolean;count:number;applied:boolean;
  applicants?:{nickname:string;message:string;appliedAt:string}[];
};
type Board={today:string;paired:boolean;campaigns:Campaign[]};
const addDays=(day:string,n:number)=>new Date(Date.parse(day)+n*86400000).toISOString().slice(0,10);
const sample={title:'연남동 구움과자 시식 체험단',place:'연남동 스탬피 베이커리',benefit:'휘낭시에 4종과 음료 2잔',
  mission:'가장 마음에 든 메뉴를 매장 사진 3장과 함께 솔직하게 소개해 주세요.'};

function Publish({today,busy,save,cancel}:{today:string;busy:boolean;save:(data:object)=>void;cancel?:()=>void}){
  const form=useRef<HTMLFormElement>(null);
  function example(){
    for(const [key,value] of Object.entries(sample)){
      const field=form.current?.elements.namedItem(key);
      if((field instanceof HTMLInputElement||field instanceof HTMLTextAreaElement)&&!field.value)field.value=value;
    }
  }
  return <Panel title="모집글 작성" action={<button className="btn" type="button" onClick={example}>예시 채우기</button>}>
    <form className="trial-compose" ref={form} onSubmit={event=>{
      event.preventDefault();
      save({...Object.fromEntries(new FormData(event.currentTarget)),action:'publish'});
    }}>
      <label>모집 제목<input name="title" maxLength={80} required placeholder={sample.title}/></label>
      <label>체험 장소 또는 방식<input name="place" maxLength={80} required placeholder="예시) 성수점 방문 또는 택배 배송"/></label>
      <label>제공 혜택<input name="benefit" maxLength={200} required placeholder={sample.benefit}/></label>
      <label>리뷰 미션<textarea rows={3} name="mission" maxLength={500} required placeholder={sample.mission}/></label>
      <div className="trial-fields">
        <label>모집 채널<select name="channel">{Object.entries(channels).map(([key,name])=><option value={key} key={key}>{name}</option>)}</select></label>
        <label>모집 인원 (명)<input name="capacity" type="number" inputMode="numeric" min="1" max="100" defaultValue="1" required/></label>
        <label>마감일 (한국 시간)<input name="deadline" type="date" min={today} max={addDays(today,60)} defaultValue={addDays(today,7)} required/></label>
      </div>
      <p>가상 정보만 입력하세요. 마감일 당일까지 본인의 체험단 계정 한 개로 신청할 수 있어요.</p>
      <div className="trial-row">
        <button className="btn btn-primary" type="submit" disabled={busy}>테스트 모집 올리기</button>
        {cancel&&<button type="button" className="btn" disabled={busy} onClick={cancel}>작성 취소</button>}
      </div>
    </form>
  </Panel>;
}

function OtherRole({brand,entry,switchForm,paired}:{brand:boolean;entry:string;switchForm:ReactNode;paired:boolean}){
  const other=brand?'체험단':'브랜드';
  const url=location.origin+entry;
  const [copied,setCopied]=useState(false);
  const manual=useRef<HTMLInputElement>(null);
  async function copy(){
    try{await navigator.clipboard.writeText(url);setCopied(true)}
    catch{manual.current?.focus();manual.current?.select()}
  }
  return <aside className="trial-help">
    <h2>{brand?'체험단으로 신청해 보기':'브랜드에서 신청자 확인하기'}</h2>
    {paired&&<p>두 계정이 연결됐어요. {other} 창에서 <b>목록 새로고침</b>을 누르세요.</p>}
    <details open={!paired}>
      <summary>두 화면을 함께 열려면</summary>
      <p>아래 주소를 <b>시크릿 창 또는 다른 브라우저</b>에 붙여 넣으세요. 최고관리자 로그인과 인증 앱 확인 후 같은 카카오로 로그인해 <b>{other}</b>을 선택하세요. 처음이면 프로필을 등록해 주세요.</p>
      <div className="trial-row"><input readOnly aria-label="다른 창에서 열 테스트 로그인 주소" ref={manual} value={url} onFocus={e=>e.target.select()}/>
        <button className="btn" type="button" onClick={copy}>{copied?'주소 복사 완료':'주소 복사'}</button></div>
    </details>
    <details><summary>이 창에서 {other} 계정으로 전환하려면</summary>
      <p>로그아웃하면 작성 중인 내용은 사라져요. 최고관리자로 인증하고 같은 카카오로 로그인한 뒤 {other} 유형을 선택하세요.</p>
      {switchForm}
    </details>
  </aside>;
}

export function TrialBoard({brand,entry,switchForm}:{brand:boolean;entry:string;switchForm:ReactNode}){
  const [data,set]=useState<Board>();
  const [notice,say]=useState(''),[error,fail]=useState(''),[busy,wait]=useState(false);
  const [composing,compose]=useState(false);
  const lock=useRef(false),reading=useRef<AbortController|null>(null);
  const feedback=useRef<HTMLDivElement>(null);
  function report(e:unknown){
    fail(e instanceof LocalError?e.message:'연결을 확인한 뒤 목록을 새로고침해 처리 결과를 확인하세요.');
    if(e instanceof LocalError&&[401,403].includes(e.status)&&!['CHANNEL','ACTIVITY_RESTRICTED'].includes(e.code||''))set(undefined);
  }
  async function read(manual=false){
    if(lock.current)return;
    reading.current?.abort();
    const controller=reading.current=new AbortController();
    try{
      const result=await api<Board>(endpoint,undefined,'GET',controller.signal);
      if(controller.signal.aborted)return;
      set(result);
      if(manual){fail('');say('최신 목록을 불러왔어요.')}
    }catch(e){if(!controller.signal.aborted)report(e)}
  }
  useEffect(()=>{
    read();
    const refresh=()=>{if(document.visibilityState==='visible')read()};
    document.addEventListener('visibilitychange',refresh);
    window.addEventListener('focus',refresh);
    return ()=>{reading.current?.abort();document.removeEventListener('visibilitychange',refresh);window.removeEventListener('focus',refresh)};
  },[]);
  async function save(body:object,message:string){
    if(lock.current)return;
    lock.current=true;reading.current?.abort();
    wait(true);fail('');say('');
    try{
      const result=await api<Board>(endpoint,body);
      set(result);compose(false);say(message);
    }catch(e){report(e)}
    finally{
      lock.current=false;wait(false);
      requestAnimationFrame(()=>feedback.current?.focus());
    }
  }
  const rows=data?.campaigns||[];
  const creating=brand&&(composing||!rows.length);
  return <div className="wrap trial-board">
    <PageHead title={brand?'테스트 모집 관리':'테스트 체험단 신청'} actions={<Link className="btn" to={brand?'/business':'/my'}>{brand?'브랜드 센터':'내 활동'}</Link>}>
      같은 카카오의 브랜드와 체험단에만 보여요. 공개 게시, 결제, 알림 발송은 없어요.
    </PageHead>
    <div tabIndex={-1} ref={feedback} className="trial-feedback">
      {error?<StateView compact kind="error" title="요청을 확인해 주세요" actions={<button className="btn" onClick={()=>read(true)}>목록 다시 확인</button>}>{error}</StateView>:
       notice&&<p role="status">{notice}</p>}
    </div>
    {!data&&!error&&<Skeleton/>}
    {data&&<>
      {creating&&<Publish today={data.today} busy={busy} save={body=>save(body,'비공개 모집을 올렸어요. 이제 체험단 계정으로 신청해 보세요.')} cancel={rows.length?()=>compose(false):undefined}/>}
      {(!brand||rows.length>0)&&<>
        <div className="trial-row">
          <h2>{brand?'내가 올린 모집':'모집과 신청 내역'}</h2>
          <button disabled={busy} type="button" className="btn" onClick={()=>read(true)}>목록 새로고침</button>
          {brand&&!creating&&<button type="button" disabled={busy} className="btn btn-primary" onClick={()=>{compose(true);say('');fail('');window.scrollTo(0,0)}}>새 모집 작성</button>}
        </div>
        {!rows.length&&<StateView compact title="아직 테스트 모집이 없어요">{data.paired?'브랜드에서 먼저 비공개 모집을 올려 주세요.':'브랜드를 등록할 때와 같은 카카오 계정인지 확인해 주세요.'}</StateView>}
        {rows.map(item=><Panel key={item.id} title={item.title} action={<Status tone={item.applied?'ok':item.open?'info':'neutral'}>
          {item.applied?'신청 완료':item.open?'모집 중':'모집 마감'}</Status>}>
          <p className="trial-meta">{item.brand} · {channels[item.channel]} · {item.deadline}까지{!item.open&&item.applied?' · 마감':''}</p>
          <dl><dt>장소·방식</dt><dd>{item.place}</dd><dt>제공 혜택</dt><dd>{item.benefit}</dd>
            <dt>리뷰 미션</dt><dd>{item.mission}</dd><dt>신청 현황</dt><dd>신청 {item.count}명 / 모집 {item.capacity}명</dd></dl>
          {brand?<div className="trial-applicants">
            <h3>신청자 {item.count}명</h3>
            {item.applicants?.map(a=><div key={a.appliedAt} className="trial-receipt">
              <strong>{a.nickname}</strong> · {displayTime(a.appliedAt)}<p>{a.message}</p>
            </div>)}
            {item.open&&<button className="btn" disabled={busy} onClick={()=>{
              if(window.confirm('테스트 모집을 마감할까요? 마감 후에는 새 신청을 받을 수 없어요.'))save({action:'close',campaignId:item.id},'모집을 마감했어요.');
            }}>모집 마감</button>}
          </div>:item.applied?<button type="button" className="btn" disabled={busy} onClick={()=>{
            if(window.confirm('신청을 취소할까요? 신청 메시지도 함께 삭제돼요.'))save({action:'withdraw',campaignId:item.id},'신청을 취소했어요.');
          }}>신청 취소</button>:item.open&&<form className="trial-compose" onSubmit={event=>{
            event.preventDefault();
            save({action:'apply',campaignId:item.id,message:new FormData(event.currentTarget).get('message')},'신청이 접수됐어요. 브랜드에서 닉네임과 신청 메시지를 확인할 수 있어요.');
          }}>
            <label>신청 메시지<textarea name="message" placeholder="어떤 후기를 남기고 싶은지 적어 주세요. 연락처는 입력하지 마세요." rows={2} maxLength={300} required/></label>
            <div><button type="submit" className="btn btn-primary" disabled={busy}>체험단 신청하기</button></div>
          </form>}
        </Panel>)}
      </>}
      {(!brand||rows.length>0)&&<OtherRole brand={brand} paired={data.paired} entry={entry} switchForm={switchForm}/>}
    </>}
  </div>;
}
