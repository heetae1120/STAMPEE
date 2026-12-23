import { StoreLocation } from '../components/map/StoreLocation';

import { ActionForm, Area, Field, Select } from '../phase02/forms';
import { api, categories } from '../phase02/model';
import { Link } from '../router';
import { type DirectoryRecord } from './model';

function DirectoryForm({mode,record,brands,refresh}:{mode:'brands'|'venues';record?:DirectoryRecord;brands:DirectoryRecord[];refresh:()=>void}){
 const p=record?.profile, base='/business/directory/'+mode;
 const value=(key:string)=>p?.[key];
 return <ActionForm key={record?.version} button={record?'수정 저장':'등록'} onDone={refresh} run={f=>{
   const values=Object.fromEntries(f);
   return api(base+(record?'/'+record.id:''),{...values,version:record?.version,...(mode==='venues'?{
     latitude:values.latitude===''?null:Number(values.latitude),longitude:values.longitude===''?null:Number(values.longitude),
     brand_id:record?.brand_id??values.brand_id,
   }:{})},record?'PATCH':'POST');
 }}>
   <div className="biz-fields">
     <Field label={mode==='brands'?'브랜드명':'매장명'} name="name" value={p?.name} required/>
     {mode==='venues'&&!record&&<Select label="소속 브랜드" name="brand_id" options={Object.fromEntries(brands.map(b=>[b.id,b.profile.name]))}/>}
     <Select label="업종" name="category" options={categories} value={p?.category}/>
     <Field label={mode==='brands'?'로고 HTTPS 주소':'대표 이미지 HTTPS 주소'} name="image" type="url" value={value('image')}/>
     {mode==='brands'?<>
       <Field label="홈페이지 HTTPS 주소" name="website" type="url" value={value('website')}/>
       <Field label="SNS HTTPS 주소" name="sns" type="url" value={value('sns')}/>
       <Area label="브랜드 소개" name="description" value={String(value('description')??'')}/>
       <Area label="대표 상품·서비스" name="offering" value={String(value('offering')??'')}/>
     </>:<>
       <StoreLocation initial={{address:value('address'),latitude:value('latitude'),longitude:value('longitude')}}/><Field label="지역" name="region" value={value('region')} required/>
       <Field label="매장 연락처" name="phone" type="tel" value={value('phone')}/><Field label="운영 시간" name="hours" value={value('hours')} required/>
       <Field label="네이버 플레이스 HTTPS 주소" name="naverUrl" type="url" value={value('naverUrl')}/>
       <Area label="방문 가능 조건" name="conditions" value={String(value('conditions')??'')}/>
     </>}
   </div>
 </ActionForm>;
}
export function Directory({mode,records,brands,refresh}:{mode:'brands'|'venues';records:DirectoryRecord[];brands:DirectoryRecord[];refresh:()=>void}){
 const name=mode==='brands'?'브랜드':'매장';
 return <>
   <h1>{name} 관리</h1>
   {mode==='venues'&&<p className="biz-caption">매장을 등록하거나 수정하면 운영자가 검증과 지도 공개를 확인합니다.</p>}
   {!records.length&&<p className="biz-empty">등록한 {name}이 없어요.</p>}
   {records.map(item=><details className="biz-panel" key={item.id}>
     <summary><strong>{item.profile.name}</strong> {mode==='venues'&&<span className="biz-badge">{item.map_approved?'지도 공개 승인':item.verified?'검증 완료':'검증 대기'}</span>}</summary>
     <p><Link to={'/business/campaigns?'+(mode==='brands'?'brand_id=':'venue_id=')+item.id}>연결된 캠페인 보기</Link></p>
     <DirectoryForm mode={mode} record={item} brands={brands} refresh={refresh}/>
   </details>)}
   {mode==='brands'||brands.length?<section className="biz-panel"><h2>{name} 등록</h2>
     <DirectoryForm mode={mode} brands={brands} refresh={refresh}/>
   </section>:<p><Link to="/business/brands">브랜드 먼저 등록</Link></p>}
 </>;
}
