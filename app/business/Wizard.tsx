import {freeRecruitment} from '../auth/managed';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api, asKst, categories, channels, kinds, lines, localTime, timing, timeKeys, type Kind, type Meta } from '../phase02/model';
import { Area, Field, Select } from '../phase02/forms';
import { Link, navigate } from '../router';
import { errorText, type BusinessCampaign, type DirectoryRecord } from './model';

const steps=['기본 설정','체험 혜택','모집 조건','리뷰 미션','최종 검토'];
export default function Wizard({campaign,brands,venues,meta,verified}:{verified?:boolean;campaign?:BusinessCampaign;brands:DirectoryRecord[];venues:DirectoryRecord[];meta:Meta}){
 const from=__HOSTED__&&!campaign?new URLSearchParams(location.search):null;
 const initialKind=from?.get('kind');
 const [step,setStep]=useState(0),[kind,setKind]=useState<Kind>(campaign?.kind??(initialKind==='editorial'||initialKind==='delivery'?initialKind:'visit'));
 const [brand,setBrand]=useState(campaign?.brand_id??brands[0]?.id??''),[busy,setBusy]=useState(false);
 const [preview,setPreview]=useState<FormData>(),[message,setMessage]=useState('');
 const form=useRef<HTMLFormElement>(null), heading=useRef<HTMLHeadingElement>(null);
 const d=campaign?.details;
 const [photo,setPhoto]=useState(d?.image??'');
 const [file,setFile]=useState<{name:string;type:string;data:string}>();
 const [reading,setReading]=useState(false);
 const readId=useRef(0);
 function pick(image?:File){
   const id=++readId.current;
   setFile(undefined);setPhoto('');setMessage('');setReading(false);
   if(!image)return;
   if(!['image/jpeg','image/png'].includes(image.type)||image.size>2*1024*1024||!image.size){
     setMessage('2MB 이하 JPG 또는 PNG 파일을 선택해 주세요.');return;
   }
   const reader=new FileReader();
   setReading(true);
   reader.onloadend=()=>{
     if(id!==readId.current)return;
     setReading(false);
     if(typeof reader.result!=='string'){setMessage('사진을 읽지 못했어요. 다시 선택해 주세요.');return;}
     setPhoto(reader.result);
     setFile({name:image.type==='image/png'?'cover.png':'cover.jpg',type:image.type,data:reader.result.split(',')[1]});
   };
   reader.readAsDataURL(image);
 }
 // Same-document history holds only the step number. Fields stay in this mounted form.
 const page=useRef(location.href);
 useEffect(()=>{
   const pop=()=>{
     if(location.href!==page.current)return;
     setStep(history.state?.campaignStep??0);
     setMessage('');
     setPreview(new FormData(form.current!));
   };
   window.addEventListener('popstate',pop);
   return ()=>window.removeEventListener('popstate',pop);
 },[]);
 function show(index:number){
   if(index===step)return;
   const state={...history.state,campaignStep:index};
   if(index>step)history.pushState(state,'');
   else history.replaceState(state,'');
   setStep(index);setMessage('');requestAnimationFrame(()=>heading.current?.focus());
 }
 if(!brands.length)return <p className="biz-empty">캠페인을 등록하려면 <Link to="/business/brands">브랜드를 먼저 등록</Link>해 주세요.</p>;
 const available=venues.filter(v=>v.brand_id===brand);
 function advance(){
   const current=form.current?.querySelector<HTMLElement>('fieldset[data-step]:not([hidden])');
   const fields=Array.from(current?.querySelectorAll<HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement>('input,select,textarea')??[]);
   const invalid=fields.find(field=>!field.validity.valid);
   if(invalid){invalid.reportValidity();return;}
   const input=new FormData(form.current!);
   if(step===0&&(kind==='visit'&&!input.get('venue_id')||!input.getAll('channels').length)){
     setMessage('등록된 매장과 콘텐츠 채널을 선택해 주세요.');return;
   }
   setPreview(input);show(step+1);
 }
 async function save(e:FormEvent<HTMLFormElement>){
   e.preventDefault();
   if(step<4||busy||reading)return;
   const f=new FormData(e.currentTarget), submit=(e.nativeEvent as SubmitEvent).submitter?.getAttribute('value')==='review';
   const values=Object.fromEntries(f), listKeys=['gallery','conditions','eligibility','mission','keywords','notices'];
   const input={...values,image:file?'':photo,cover:file,version:campaign?.version,quota:Number(values.quota),stamps:campaign?.stamps??1,
     sticker_id:campaign?.sticker_id??meta.stickers[0]?.id,channels:f.getAll('channels'),
     ...Object.fromEntries(timeKeys.map(key=>[key,asKst(String(f.get(key)??''))])),
     ...Object.fromEntries(listKeys.map(key=>[key,lines(f.get(key))])),
     visit:{hours:values.hours,menu:values.menu,extraCost:values.extraCost,reservation:f.has('reservation'),
       companions:Number(values.companions),excludedDays:f.getAll('excluded').map(Number)},
     delivery:{options:lines(f.get('options')),method:values.method,expectedAt:asKst(String(values.expectedAt??'')),feePayer:values.feePayer}};
   const endpoint='/business/campaigns';
   setBusy(true);setMessage('');
   try{
     const saved=await api<BusinessCampaign>(endpoint+(campaign?'/'+campaign.id:''),input,campaign?'PATCH':'POST');
     if(submit){
       try{await api(endpoint+'/'+saved.id+'/submit',{version:saved.version,reason:'사업자 검토 요청'});}
       catch(error){navigate(endpoint+'/'+saved.id+'?saved=retry');return;}
     }
     navigate(endpoint+'/'+saved.id+(submit?'?saved=review':'?saved=draft'));
   }catch(error){setMessage(errorText(error));}
   finally{setBusy(false);}
 }
 return <form className="biz-wizard biz-panel" ref={form} onSubmit={save} noValidate>
   <ol className="biz-steps">{steps.map((name,i)=><li key={name}><button type="button" disabled={i>step}
     aria-current={i===step?'step':undefined} data-done={i<step||undefined} onClick={()=>show(i)}>{i+1}. {name}</button></li>)}</ol>
   <p className="biz-step-guide">{step+1} / {steps.length} · {['브랜드와 체험 방식을 고르세요.','참여자가 받을 혜택과 부담할 금액을 구분해 주세요.','모집과 리뷰 일정은 한국 시간으로 입력하세요.','리뷰에서 확인할 항목을 한 줄씩 적으세요.','아래 내용을 확인하고 임시저장하거나 검토를 요청하세요.'][step]}</p>
   <h2 ref={heading} tabIndex={-1}>{steps[step]}</h2>
   <fieldset data-step hidden={step!==0}><legend className="biz-sr">기본 설정</legend><div className="biz-fields">
     <Select label="브랜드" name="brand_id" value={brand} options={Object.fromEntries(brands.map(b=>[b.id,b.profile.name]))} onChange={setBrand}/>
     <Select label="체험 방식" name="kind" options={kinds} value={kind} onChange={v=>setKind(v as Kind)}/>
     {kind==='visit'?<Select key={brand} label="매장" name="venue_id" value={campaign?.venue_id??''} options={{'':'매장 선택',...Object.fromEntries(available.map(v=>[v.id,v.profile.name]))}}/>:
       <Field key={brand} label="대표 상품 또는 서비스" name="offering" value={String(d?.offering??brands.find(b=>b.id===brand)?.profile.offering??'')}/>}
     {kind==='visit'&&!available.length&&<Link to="/business/venues">방문 매장 등록</Link>}
     <Field label="캠페인명" name="title" value={campaign?.title} required/>
     <Select label="업종" name="category" value={campaign?.category} options={categories}/>
     <div className="biz-cover">
      <label>대표 사진 · JPG 또는 PNG, 2MB 이하
       <input type="file" accept="image/png,image/jpeg" disabled={reading} onChange={e=>{pick(e.target.files?.[0]);e.target.value=''}}/>
      </label>
      {reading&&<p role="status">사진을 읽고 있어요.</p>}
      {photo.startsWith('data:')?<><img src={photo} alt="선택한 대표 사진"/><button type="button" className="btn" onClick={()=>pick()}>사진 제거</button></>:
       <label>또는 대표 이미지 HTTPS 주소<input type="url" name="image" pattern="https://.+" value={photo} disabled={reading} onChange={e=>setPhoto(e.target.value)}/></label>}
      <small>사진은 저장할 때 축소돼요. 증빙 서류와 개인 연락처는 올리지 마세요.</small>
     </div>
   </div>
   <div className="biz-checks" role="group" aria-label="콘텐츠 채널">{Object.entries(channels).map(([key,n])=><label key={key}>
     <input type="checkbox" name="channels" value={key} defaultChecked={campaign?.channels.includes(key as keyof typeof channels)??from?.get('channels')?.split(',').includes(key)??key==='blog'}/> {n}</label>)}</div></fieldset>
   <fieldset data-step hidden={step!==1}><legend className="biz-sr">체험 혜택</legend><div className="biz-fields">
     <Area label="제공 상품·서비스와 수량" name="offer" value={d?.offer} required/>
     <Area label="제공 혜택 및 추가 비용 안내" name="benefit" value={d?.benefit} required/>
     <Area label="추가 이미지 HTTPS 주소 · 줄마다 하나" name="gallery" value={d?.gallery}/>
     {kind==='visit'&&<><Field label="제공 메뉴" name="menu" value={d?.visit?.menu} required/>
       <Field label="매장 추가 비용" name="extraCost" value={d?.visit?.extraCost??'없음'} required/></>}
     {kind==='delivery'&&<><Area label="상품 옵션 · 줄마다 하나" name="options" value={d?.delivery?.options}/>
       <Field label="배송 방법" name="method" value={d?.delivery?.method} required/>
       <Select label="배송비 부담" name="feePayer" value={d?.delivery?.feePayer} options={{brand:'브랜드',reviewer:'리뷰어'}}/></>}
   </div></fieldset>
   <fieldset data-step hidden={step!==2}><legend className="biz-sr">모집 조건</legend><div className="biz-fields">
     <Field label="모집 인원" name="quota" type="number" value={campaign?.quota??(Number(from?.get('quota'))||5)} required/>
     {kind!=='visit'&&<Field label="활동 지역" name="region" value={d?.region}/>}
     {timeKeys.map(key=><Field key={key} label={timing[key]+' (KST)'} name={key} type="datetime-local" value={campaign?localTime(campaign[key]):undefined} required/>)}
     <Area label="신청 자격 · 줄마다 하나" name="eligibility" value={d?.eligibility}/>
     <Area label="신청 조건 · 줄마다 하나" name="conditions" value={d?.conditions}/>
     {kind==='visit'&&<><Field label="방문 가능 시간 · 비우면 매장 운영 시간 적용" name="hours" value={d?.visit?.hours}/>
       <Field label="동반 가능 인원" name="companions" type="number" value={d?.visit?.companions??0} required/>
       <label><input type="checkbox" name="reservation" defaultChecked={d?.visit?.reservation}/> 예약 필요</label>
       <div className="biz-checks" role="group" aria-label="제외 요일">제외 요일 {Array.from('일월화수목금토',(v,i)=><label key={i}>
        <input type="checkbox" name="excluded" value={i} defaultChecked={d?.visit?.excludedDays.includes(i)}/> {v}</label>)}</div></>}
     {kind==='delivery'&&<Field label="배송 예정 (KST)" name="expectedAt" type="datetime-local" value={d?.delivery?localTime(d.delivery.expectedAt):undefined} required/>}
   </div></fieldset>
   <fieldset data-step hidden={step!==3}><legend className="biz-sr">리뷰 미션</legend>
     <p>필수 콘텐츠 유형, 촬영 항목, 분량 및 정보를 적어 주세요. 리뷰어는 광고·제공 사실을 표시하고 체험을 바탕으로 자유롭게 작성합니다.</p>
     <Area label="필수 미션 · 줄마다 하나" name="mission" value={d?.mission} required/>
     <Area label="키워드 · 줄마다 하나" name="keywords" value={d?.keywords}/>
     <Area label="유의 사항 · 줄마다 하나" name="notices" value={d?.notices}/>
   </fieldset>
   {step===4&&preview&&<div className="biz-preview">
     {(photo.startsWith('https://')||photo.startsWith('data:image/'))&&<img className="biz-preview-photo" src={photo} referrerPolicy="no-referrer" alt="모집 대표 사진"/>}
     <h3>{String(preview.get('title'))}</h3>
     <p>{brands.find(b=>b.id===brand)?.profile.name} · {kinds[kind]} · {String(preview.get('quota'))}명</p>
     <p>{preview.getAll('channels').map(c=>channels[c as keyof typeof channels]).join(', ')}</p>
     <p>{String(preview.get('offer'))} · {String(preview.get('benefit'))}</p><p>{String(preview.get('mission'))}</p>
     <dl className="biz-values">{timeKeys.map(key=><div key={key}><dt>{timing[key]}</dt><dd>{String(preview.get(key)).replace('T',' ')} KST</dd></div>)}</dl>
     <p>광고·제공 사실과 비용 부담을 표시하고 솔직하게 작성해 주세요. 리뷰 승인 시 스탬프 {campaign?.stamps??1}개와 {meta.stickers.find(s=>s.id===(campaign?.sticker_id??meta.stickers[0]?.id))?.name} 스티커를 지급해요. 같은 스티커는 한 번만 수집해요.</p>
     {(campaign?.free_recruitment??freeRecruitment)?<p>무료 모집입니다. 사업자 인증과 운영자 검토가 끝나면 캠페인 현황에서 공개하세요. 시작일 전에는 예약됩니다.</p>:
     <p>검토 승인 후에도 견적과 주문, 별도 공개 요청이 필요해요. <Link target="_blank" rel="noopener" to="/business/services">서비스 구성과 예상 비용 확인</Link></p>}
   </div>}
   {message&&<p role="alert">{message}</p>}
   <div className="biz-actions">
    {step>0&&<button type="button" onClick={()=>show(step-1)}>이전 단계</button>}
    {step<4?<button type="button" className="biz-primary" onClick={advance} disabled={reading}>다음 단계</button>:
      <><button type="submit" value="draft" disabled={busy}>임시저장</button><button type="submit" value="review" className="biz-primary" disabled={busy||(__HOSTED__&&!verified)}>{busy?'저장 중…':__HOSTED__&&!verified?'사업자 인증 후 검토 요청':'저장하고 검토 요청'}</button></>}
   </div>
 </form>;
}
