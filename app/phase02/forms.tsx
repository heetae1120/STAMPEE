import { type FormEvent, type ReactNode, useState } from 'react';
import { Link } from '../router';
import { channels,premierNames,categories,kinds,timing,timeKeys,localTime,asKst,selected,lines,LocalError,type Campaign,type Meta,type Kind,type Application } from './model';

export function Field({label,name,value,type='text',required=false}:{label:string;name:string;value?:string|number;type?:string;required?:boolean}){
 return <label>{label}<input name={name} type={type} defaultValue={value} step={type==='number'?'any':undefined} required={required}/></label>;
}
export function Area({label,name,value,required=false}:{label:string;name:string;value?:string|string[];required?:boolean}){
 return <label>{label}<textarea name={name} defaultValue={Array.isArray(value)?value.join('\n'):value} rows={3} required={required}/></label>;
}
export function Select({label,name,options,value,onChange}:{label:string;name:string;options:Record<string,string>;value?:string;onChange?:(value:string)=>void}){
 return <label>{label}<select name={name} defaultValue={value} onChange={onChange?e=>onChange(e.target.value):undefined}>
  {Object.entries(options).map(([key,title])=><option key={key} value={key}>{title}</option>)}
 </select></label>;
}
// `secondary`: a second form on a screen that already has its primary action (DESIGN.md: one .btn-primary per screen).
export function ActionForm({children,button,run,onDone,secondary=false}:{children:ReactNode;button:string;run:(f:FormData)=>Promise<unknown>;onDone?:()=>void;secondary?:boolean}){
 const [pending,setPending]=useState(false),[status,setStatus]=useState(''),[error,setError]=useState('');
 async function submit(e:FormEvent<HTMLFormElement>){
   e.preventDefault();
   if(pending)return;
   setPending(true);setStatus('');setError('');
   try {await run(new FormData(e.currentTarget));setStatus('저장했어요.');onDone?.();}
   catch(e){setError(e instanceof LocalError?Object.keys(e.fields).length?e.message+' ('+Object.keys(e.fields).join(', ')+')':e.message:'요청에 실패했어요. 서버 상태를 확인해 주세요.');}
   finally{setPending(false);}
 }
 return <form className="form p2-form" onSubmit={submit}>
   {children}<button className={secondary?'btn':'btn btn-primary'} disabled={pending}>{pending?'처리 중…':button}</button>
   {error&&<p role="alert" className="error">{error}</p>}{status&&<p role="status">{status}</p>}
 </form>;
}

// Selecting a Premier audience also chooses the one channel on which reviews must be posted.
export function CampaignChannels({initial,defaults=['blog'],business=false}:{
 initial?:keyof typeof premierNames; defaults?:string[]; business?:boolean;
}){
 const [audience,setAudience]=useState<string>(initial??'');
 const [chosen,setChosen]=useState(defaults);
 return <>
  <Select label="모집 대상" name="premierChannel" value={audience}
   options={{'':'일반 체험단',...premierNames}} onChange={setAudience}/>
  {audience?<><input type="hidden" name="channels" value={audience}/>
   <p>선택한 채널에서 프리미어 심사를 통과한 회원만 해당 채널로 신청할 수 있어요.</p></>:
   <div className={business?'biz-checks':'p2-checks'} role="group" aria-label="콘텐츠 채널">
    {Object.entries(channels).map(([key,name])=><label key={key}>
     <input type="checkbox" name="channels" value={key} checked={chosen.includes(key)}
      onChange={e=>setChosen(e.target.checked?[...chosen,key]:chosen.filter(ch=>ch!==key))}/> {name}
    </label>)}
   </div>}
 </>;
}

export function CampaignForm({campaign,meta,admin,save}:{campaign?:Campaign;meta:Meta;admin:boolean;save:(data:unknown)=>Promise<unknown>}){
 const [kind,setKind]=useState<Kind>(campaign?.kind??'visit');
 const [preview,setPreview]=useState(false);
 const [draft,setDraft]=useState<{title:string;offer:string;benefit:string;image:string}|null>(null);
 const d=campaign?.details;
 function collect(f:FormData){
   const values=Object.fromEntries(f);
   const fields=['gallery','eligibility','conditions','mission','keywords','notices'] as const;
   return {...values,version:campaign?.version,quota:Number(values.quota),stamps:Number(values.stamps),channels:selected(f.getAll('channels')),
     ...Object.fromEntries(timeKeys.map(key=>[key,asKst(String(values[key]))])),
     ...Object.fromEntries(fields.map(key=>[key,lines(f.get(key))])),
     ...(kind==='visit'?{visit:{address:values.address,latitude:Number(values.latitude),longitude:Number(values.longitude),naverUrl:values.naverUrl,
       hours:values.hours,reservation:f.has('reservation'),companions:Number(values.companions),excludedDays:f.getAll('excludedDays').map(Number),
       menu:values.menu,extraCost:values.extraCost}}:{}),
     ...(kind==='delivery'?{delivery:{options:lines(f.get('options')),method:values.method,expectedAt:asKst(String(values.expectedAt)),feePayer:values.feePayer}}:{})};
 }
 return <ActionForm button={campaign?'변경 저장':'임시저장'} run={f=>save(collect(f))}>
  <div className="p2-grid">
   <Field label="체험단 제목" name="title" value={campaign?.title} required/>
   {admin&&!campaign&&<Select label="사업자 조직" name="organization_id" options={Object.fromEntries(meta.organizations.map(o=>[o.id,o.name]))}/>}
   <Field label="브랜드" name="brand" value={d?.brand} required/><Field label="매장명" name="venue" value={d?.venue} required={kind==='visit'}/>
   <Select label="체험 방식" name="kind" options={kinds} value={kind} onChange={v=>setKind(v as Kind)}/>
   <Select label="카테고리" name="category" options={categories} value={campaign?.category}/>
   {d?.image.startsWith('data:')?<input type="hidden" name="image" value={d.image}/>:<Field label="대표 이미지 HTTPS 주소" name="image" value={d?.image} type="url"/>}<Field label="지역" name="region" value={d?.region} required={kind==='visit'}/>
   <Field label="모집 인원" name="quota" value={campaign?.quota??1} type="number" required/>
   <Field label="지급 스탬프" name="stamps" value={campaign?.stamps??1} type="number" required/>
   <Select label="지급 스티커" name="sticker_id" value={campaign?.sticker_id} options={Object.fromEntries(meta.stickers.map(s=>[s.id,s.name]))}/>
   {timeKeys.map(key=><Field key={key} label={timing[key]+' (KST)'} name={key} value={campaign?localTime(campaign[key]):undefined} type="datetime-local" required/>)}
  </div>
  <fieldset><legend>콘텐츠 채널</legend><CampaignChannels initial={d?.premierChannel} defaults={campaign?.channels}/></fieldset>
  <div className="p2-grid">
   <Area label="상세 이미지 HTTPS 주소 · 줄마다 하나" name="gallery" value={d?.gallery}/>
   <Area label="제공 상품·서비스" name="offer" value={d?.offer} required/>
   <Area label="제공 혜택" name="benefit" value={d?.benefit} required/>
   <Area label="신청 자격 · 줄마다 하나" name="eligibility" value={d?.eligibility}/>
   <Area label="신청 조건 · 줄마다 하나" name="conditions" value={d?.conditions}/>
   <Area label="리뷰 미션 · 줄마다 하나" name="mission" value={d?.mission} required/>
   <Area label="필수 키워드 · 줄마다 하나" name="keywords" value={d?.keywords}/>
   <Area label="유의 사항 · 줄마다 하나" name="notices" value={d?.notices}/>
  </div>
  {kind==='visit'&&<fieldset><legend>방문 안내</legend><div className="p2-grid">
   <Field label="매장 주소" name="address" value={d?.visit?.address} required/><Field label="네이버 지도 URL" name="naverUrl" value={d?.visit?.naverUrl} type="url"/>
   <Field label="위도" name="latitude" value={d?.visit?.latitude} type="number" required/>
   <Field label="경도" name="longitude" value={d?.visit?.longitude} type="number" required/>
   <Field label="방문 가능 시간" name="hours" value={d?.visit?.hours} required/>
   <Field label="동반 가능 인원" name="companions" value={d?.visit?.companions??0} type="number" required/>
   <Field label="제공 메뉴" name="menu" value={d?.visit?.menu} required/>
   <Field label="추가 비용" name="extraCost" value={d?.visit?.extraCost??'없음'} required/>
  </div><label><input type="checkbox" name="reservation" defaultChecked={d?.visit?.reservation}/> 예약 필요</label>
  <div className="p2-checks">방문 제외 요일 {Array.from('일월화수목금토',(v,i)=><label key={i}><input type="checkbox" name="excludedDays" value={i} defaultChecked={d?.visit?.excludedDays.includes(i)}/> {v}</label>)}</div></fieldset>}
  {kind==='delivery'&&<fieldset><legend>배송 안내</legend><div className="p2-grid">
   <Area label="상품 옵션 · 줄마다 하나" name="options" value={d?.delivery?.options}/>
   <Field label="배송 방법" name="method" value={d?.delivery?.method} required/>
   <Field label="배송 예정 (KST)" name="expectedAt" value={d?.delivery?localTime(d.delivery.expectedAt):undefined} type="datetime-local" required/>
   <Select label="배송비 부담" name="feePayer" value={d?.delivery?.feePayer} options={{brand:'브랜드',reviewer:'리뷰어'}}/>
  </div></fieldset>}
  <button type="button" className="btn" onClick={e=>{
    const f=new FormData(e.currentTarget.form!);
    setDraft({title:String(f.get('title')),offer:String(f.get('offer')),benefit:String(f.get('benefit')),image:String(f.get('image'))});setPreview(true);
  }}>미리보기</button>
  {preview&&draft&&<section className="card p2-panel"><h3>{draft.title||'제목 미입력'}</h3><p>{draft.offer}</p><p>{draft.benefit}</p>
    {draft.image.startsWith('https://')&&<img className="p2-image" src={draft.image} alt="" referrerPolicy="no-referrer"/>}</section>}
 </ActionForm>;
}
export function ReviewForm({a,save}:{a:Application;save:(body:unknown)=>Promise<unknown>}){
 return <ActionForm button={a.review_status==='changes'?'리뷰 재제출':'리뷰 제출'} run={f=>save({
   channel:a.channel,url:f.get('url'),additional:lines(f.get('additional')),message:f.get('message'),
   missions:selected(f.getAll('mission')).map(Number),experienced:f.has('experienced'),disclosed:f.has('disclosed'),
 })}>
  <p>{channels[a.channel]}</p><Field label="콘텐츠 HTTPS URL" name="url" type="url" value={a.content?.url} required/>
  <Area label="추가 콘텐츠 · 줄마다 하나" name="additional" value={a.content?.additional}/>
  {(a.mission??[]).map((mission,i)=><label key={i}><input type="checkbox" name="mission" value={i} required/> {mission}</label>)}
  <label><input type="checkbox" name="experienced" required/> 실제로 체험했어요</label>
  <label><input type="checkbox" name="disclosed" required/> 광고·제공 사실을 표시했어요</label>
  <Area label="추가 메시지" name="message" value={a.content?.message}/>
 </ActionForm>;
}
export function LocalNav({actor}:{actor?:{role:string;nickname:string}}){
 return <nav className="p2-nav" aria-label="개발 체험단"><Link to="/experiences">체험단 찾기</Link>
  {!__HOSTED__&&<Link to="/campaign-ops">개발 계정{actor?' · '+actor.nickname:''}</Link>}
  {actor?.role==='reviewer'&&<Link to="/my">내 체험·알림</Link>}
  {actor?.role==='admin'&&<Link to="/admin">체험단 운영</Link>}
  {actor?.role==='business'&&<Link to="/business">사업자 센터</Link>}
 </nav>;
}
