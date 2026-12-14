import {browserTags} from './data/tags';
import {useState,useEffect,useRef} from 'react';
import {api} from './phase02/model';
import {useLocation} from './router';
import {attribution} from './data/attribution';

type Consent={tags?:{ga?:string;gtm?:string;pixel?:string};enabled:boolean;analytics:boolean;ads:boolean;version:string;maintenance?:boolean};
function touch(){
 const section=location.pathname.split('/')[1];
 const landing=location.pathname.startsWith('/experiences/')?'campaign':section==='regions'?'region':section==='categories'?'category':section||'home';
 const utm=Object.fromEntries([...new URLSearchParams(location.search)].filter(([k])=>k.startsWith('utm_')));
 return attribution({...utm,landing,referrer:document.referrer?new URL(document.referrer).hostname:''});
}
function record(name:string,campaign?:string){
 void api('/tracking/events',{name,id:crypto.randomUUID(),campaign,touch:name==='page_view'?touch():{}}).catch(()=>{});
}
export default function Measurement(){
 const {path,full}=useLocation();
 const [state,set]=useState<Consent>(),[busy,wait]=useState(false),[note,status]=useState('');
 const previous=useRef('');
 useEffect(()=>{
   if(!state?.tags||!state.enabled||!state.analytics||location.search||location.hash||
     !['/','/explore','/experiences','/brands','/products'].includes(path))return;
   return browserTags({...state.tags,analytics:true,ads:state.ads});
 },[state,path,full]);
 useEffect(()=>{
   const controller=new AbortController();
   api<Consent>('/tracking',undefined,'GET',controller.signal).then(set,()=>{});
   return ()=>controller.abort();
 },[]);
 useEffect(()=>{
   if(!state?.analytics||!state.enabled){previous.current='';return}
   if(previous.current===full)return;
   previous.current=full;
   const q=new URLSearchParams(location.search);
   if(/^\/(admin|account|confirm|forgot|checkout|login|my|onboarding)/.test(path))return;
   if(path.startsWith('/business')){
     if(path==='/business/shop')record('view_service_product');
     return;
   }
   record('page_view');
   if(path==='/experiences'){
     record('view_campaign_list');
     if(q.get('view')==='map')record('view_map');
     if(q.get('q'))record('search_campaign');
   }
   if(path.startsWith('/experiences/'))record('view_campaign',path.split('/')[2]);
   if(path==='/explore')record('view_map');
   if(path==='/brands')record('view_business_landing');
   if(path==='/products')record('view_service_product');
   if(path.startsWith('/rewards'))record('reward_view');
   if(path==='/signup')record('sign_up_start');
 },[state,full,path]);
 useEffect(()=>{
   if(!state?.analytics||!state.enabled)return;
   let started=false;
   const focus=(e:Event)=>{
     if(!started&&e.target instanceof Element&&e.target.closest('#application-form')&&path.startsWith('/experiences/')){
       started=true;record('application_start',path.split('/')[2]);
     }
   };
   const role=(e:Event)=>{
     if(path==='/signup'&&e.target instanceof HTMLInputElement&&e.target.name==='role'&&e.target.value==='business')record('business_signup_start');
   };
   document.addEventListener('focusin',focus);document.addEventListener('change',role);
   return ()=>{document.removeEventListener('focusin',focus);document.removeEventListener('change',role)};
 },[state,path]);
 if(!state||/^\/(admin|business|confirm|checkout|forgot)/.test(path))return null;
 return <aside className="wrap discovery" aria-label="개인정보 선택">
   {state.maintenance&&<p className="notice info" role="status">일부 기능 점검 중입니다. 기존 내역과 고객지원은 이용할 수 있어요.</p>}
   {(state.enabled||path==='/account')&&<details className="faq-item" id="measurement">
    <summary>분석 및 광고 동의 설정</summary>
    <p>선택하지 않아도 가입과 신청이 가능해요. 로컬 시험에서만 유입 경로와 이용 단계를 최대 24시간 연결해요. 외부 전송은 꺼져 있어요. 선택 변경이나 철회 시 이전 분석 기록을 지워요.</p>
    <form onSubmit={async e=>{
      e.preventDefault();if(busy)return;
      const input=new FormData(e.currentTarget),analytics=input.has('analytics'),ads=input.has('ads');
      wait(true);status('');
      try{
        set(await api<Consent>('/tracking',{analytics,ads,version:state.version,touch:analytics?touch():{}}));
        status('선택을 저장했어요.');
      }catch{status('저장하지 못했어요. 새로고침 후 다시 시도해 주세요.')}
      finally{wait(false)}
    }}>
     <label><input disabled={!state.enabled} name="analytics" type="checkbox" defaultChecked={state.analytics}/>선택 분석 동의</label>
     <label><input disabled={!state.enabled} name="ads" type="checkbox" defaultChecked={state.ads}/>광고 추적 동의</label>
     <button className="btn" disabled={busy}>선택 저장</button>
     <span role="status">{note}</span>
    </form>
   </details>}
 </aside>;
}
