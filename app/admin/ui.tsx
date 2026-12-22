import { type FormEvent, type ReactNode, useState } from 'react';
import { LocalError } from '../phase02/model';
import { newKey } from './model';

// Console form: buttons are secondary by default so a screen keeps at most one primary action (DESIGN.md).
// With `idempotent`, the form sends the same `key` on every retry and only takes a new one after success,
// so a double click or a retried request cannot apply the change twice.
export function ConsoleForm({children,button,run,onDone,primary=false,confirm,idempotent=false}:{
 children?:ReactNode;button:string;run:(f:FormData)=>Promise<unknown>;onDone?:()=>void;primary?:boolean;confirm?:string;idempotent?:boolean;
}){
 const [pending,setPending]=useState(false),[status,setStatus]=useState(''),[error,setError]=useState('');
 const [key,setKey]=useState(newKey);
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();
  if(pending)return;
  if(confirm&&!window.confirm(confirm))return;
  setPending(true);setStatus('');setError('');
  const data=new FormData(e.currentTarget);
  if(idempotent)data.set('key',key);
  try{await run(data);setStatus('처리했어요.');if(idempotent)setKey(newKey());onDone?.();}
  catch(err){setError(err instanceof LocalError?err.message+(Object.keys(err.fields).length?' ('+Object.keys(err.fields).join(', ')+')':''):'요청에 실패했어요. 서버 상태를 확인해 주세요.');}
  finally{setPending(false);}
 }
 return <form className="ac-form" onSubmit={submit}>
  {children}
  <button className={'btn btn-sm'+(primary?' btn-primary':'')} disabled={pending}>{pending?'처리 중…':button}</button>
  {error&&<p role="alert" className="error">{error}</p>}{status&&<p role="status" className="ac-note">{status}</p>}
 </form>;
}
export function Input({label,name,value,type='text',required=false,min,max}:{label:string;name:string;value?:string|number|null;type?:string;required?:boolean;min?:number;max?:number}){
 return <label>{label}<input name={name} type={type} defaultValue={value??undefined} required={required} min={min} max={max}/></label>;
}
export function TextArea({label,name,value,required=false,rows=3}:{label:string;name:string;value?:string;required?:boolean;rows?:number}){
 return <label>{label}<textarea name={name} defaultValue={value} rows={rows} required={required}/></label>;
}
export function Choice({label,name,options,value}:{label:string;name:string;options:Record<string,string>;value?:string|null}){
 return <label>{label}<select name={name} defaultValue={value??undefined}>
  {Object.entries(options).map(([key,title])=><option key={key} value={key}>{title}</option>)}
 </select></label>;
}
export function Check({label,name,checked}:{label:string;name:string;checked?:boolean}){
 return <label className="ac-check"><input type="checkbox" name={name} defaultChecked={checked}/>{label}</label>;
}
export function Badge({tone,children}:{tone?:'ok'|'warn'|'bad'|'info';children:ReactNode}){
 return <span className="ac-badge" data-tone={tone}>{children}</span>;
}
// Renders its body only after it is opened, so closed rows do not fetch anything.
export function Disclosure({summary,children,className}:{summary:ReactNode;children:ReactNode;className?:string}){
 const [open,setOpen]=useState(false);
 return <details className={className} onToggle={e=>setOpen(e.currentTarget.open)}><summary>{summary}</summary>{open&&children}</details>;
}
export const kst=(local:string)=>local?local+':00+09:00':'';
