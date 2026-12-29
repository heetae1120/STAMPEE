
import { Link } from '../router';
import { useState } from 'react';
import { ActionForm, Area, Field } from '../phase02/forms';
import { LocalError, api, categories, channels, kinds } from '../phase02/model';
import { type ReviewerProfile, week } from './model';

export function Avatar({src,name}:{src:string;name:string}){
 return src?<img className="rv-avatar" src={src} alt="" referrerPolicy="no-referrer"/>:<span className="rv-avatar rv-initial" aria-hidden="true">{name.slice(0,1)}</span>;
}
function Checks({label,name,options,selected}:{label:string;name:string;options:Record<string,string>;selected:string[]}){
 return <fieldset><legend>{label}</legend><div className="rv-checks">{Object.entries(options).map(([value,title])=><label key={value}>
   <input name={name} value={value} defaultChecked={selected.includes(value)} type="checkbox"/> {title}
 </label>)}</div></fieldset>;
}
export default function Profile({profile:p,refresh}:{profile:ReviewerProfile;refresh:()=>void}){
 const [count,setCount]=useState(Math.max(1,p.links.length));
 const [conflict,setConflict]=useState(false);
 const names={...channels,other:'기타 콘텐츠'};
 return <><h1>나의 프로필과 관심사</h1><Avatar name={p.nickname} src={p.avatar}/>
  <p><Link className="rv-media-jump link" to="/my/media">블로그 · 인스타그램 · 유튜브 간편 연결 →</Link></p>
  <ActionForm button="프로필 저장" onDone={refresh} run={async f=>{
    const strings=(key:string)=>f.getAll(key).map(String);
    setConflict(false);
    const data={...Object.fromEntries(f),revision:p.revision,categories:strings('categories'),kinds:strings('kinds'),
      channels:strings('channels'),weekdays:strings('weekdays').map(Number),share:f.has('share'),
      links:Array.from({length:count},(_,index)=>({type:f.get('linkType'+index),name:f.get('linkName'+index),url:f.get('linkUrl'+index)}))
        .filter(row=>row.name||row.url)};
    try{await api('/reviewer/profile',data,'PATCH')}
    catch(error){
      if(error instanceof LocalError&&error.code==='PROFILE_CHANGED')setConflict(true);
      throw error;
    }
  }}>
    <div className="rv-tiles">
     <Field label="닉네임" name="nickname" value={p.nickname} required/>
     <Field label="프로필 이미지 HTTPS 주소" name="avatar" type="url" value={p.avatar}/>
     <Field label="활동 지역" name="region" value={p.region}/>
     <Area label="자기소개" name="bio" value={p.bio}/>
    </div>
    <Checks label="관심 카테고리" name="categories" options={categories} selected={p.categories}/>
    <Checks label="선호 체험 방식" name="kinds" options={kinds} selected={p.kinds}/>
    <Checks label="선호 콘텐츠 채널" name="channels" options={names} selected={p.channels}/>
    <Checks label="활동 가능 요일" name="weekdays" options={Object.fromEntries(week.map((day,index)=>[index,day]))} selected={p.weekdays.map(String)}/>
    <fieldset><legend>등록한 콘텐츠 채널</legend><p>채널 정보는 직접 입력하며 소유권 확인은 진행하지 않아요. 삭제하려면 채널명과 주소를 비워 주세요. 주소를 변경하거나 삭제하면 해당 채널의 프리미어 자격도 해제돼요.</p>
      {Array.from({length:count},(_,i)=><div className="rv-filters" key={i}>
       <label>채널 유형<select name={'linkType'+i} defaultValue={p.links[i]?.type??'blog'}>{Object.entries(names).map(([key,title])=><option key={key} value={key}>{title}</option>)}</select></label>
       <Field label="채널명" name={'linkName'+i} value={p.links[i]?.name}/>
       <Field label="채널 HTTPS 주소" name={'linkUrl'+i} type="url" value={p.links[i]?.url}/>
      </div>)}
      {count<8&&<button className="btn btn-sm" type="button" onClick={()=>setCount(count+1)}>채널 추가</button>}
    </fieldset>
    <label><input type="checkbox" name="share" defaultChecked={p.share}/> 최종 선정된 체험단의 담당 사업자에게 사진, 소개, 활동 지역·카테고리, 등록 채널과 현재 활동 등급 공개</label>
  </ActionForm>
  {conflict&&<button type="button" className="btn" onClick={()=>location.reload()}>최신 프로필 다시 불러오기</button>}
 </>;
}
