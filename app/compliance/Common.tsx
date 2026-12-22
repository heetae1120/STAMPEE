import { useEffect,useState,type ReactNode } from 'react';
import { api,LocalError } from '../phase02/model';
import { StateView } from '../components/system';

export const adminPath='/admin/console/';
export type Doc={title:string;policy:string;version:string;body:string;effective_on:string;impact:string;previous:string};
export const date=(s:string)=>new Date(s).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'});
export const policyUrl=(policy:string,version?:string)=>'/policies?policy='+encodeURIComponent(policy)+(version?'&version='+encodeURIComponent(version):'');
export function View<T>({path,filter,children}:{path:string;filter?:object;children:(data:T,refresh:()=>void)=>ReactNode}){
 const [n,reload]=useState(0),[value,set]=useState<T>(),[error,fail]=useState('');
 const refresh=()=>reload(n=>n+1);
 useEffect(()=>{
   const abort=new AbortController();
   fail('');set(undefined);
   api<T>(path,filter,filter?'POST':'GET',abort.signal).then(v=>{if(!abort.signal.aborted)set(v)},e=>{
     if(!abort.signal.aborted)fail(e instanceof LocalError?e.message:'연결을 확인해 주세요.');
   });
   return ()=>abort.abort();
 },[path,filter,n]);
 return <div className="policy-flow">{error?<StateView title={error} actions={<button className="btn" onClick={refresh}>다시 시도</button>}>
   {path.startsWith(adminPath)&&<a href="/account">계정 설정에서 인증 앱 확인</a>}</StateView>:value===undefined?<p role="status">불러오는 중…</p>:children(value,refresh)}</div>;
}
export function saveBlob(blob:Blob,file:string){
 const link=document.createElement('a');
 link.href=URL.createObjectURL(blob);link.download=file;link.click();
 setTimeout(()=>URL.revokeObjectURL(link.href),1000);
}
export function Check({name,text,required=false,checked=false}:{name:string;text:string;required?:boolean;checked?:boolean}){
 return <label className="policy-check"><input type="checkbox" name={name} required={required} defaultChecked={checked}/>{text}</label>;
}
