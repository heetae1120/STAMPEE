// Compare the Tokyo sender records supplied by Resend to public DNS.
// No provider key, delivery, or change to the release state.
import {Resolver} from 'node:dns/promises';
import {readFile} from 'node:fs/promises';

const domain='stampee.co.kr';
const required=[
  {record:'DKIM',name:'resend._domainkey',type:'TXT'},
  {record:'SPF',name:'send',type:'CNAME',value:'send.forge.rmta.net'},
  {record:'SPF',name:'rsend',type:'CNAME',value:'rsend-apne1.forge.rmta.net'}
];
const dnsName=s=>s.toLowerCase().replace(/\.$/,'');
function valid(ok){if(!ok)throw Error('INVALID_RECORDS')}

export function senderRecords(input){
  valid(input?.name===domain&&Array.isArray(input.records)&&input.records.length<=16);
  const rows=input.records.filter(r=>r?.record==='DKIM'||r?.record==='SPF');
  valid(rows.length===required.length);
  return required.map(expected=>{
    const row=rows.find(r=>r.record===expected.record&&r.type===expected.type&&typeof r.name==='string'&&
      [expected.name,expected.name+'.'+domain].includes(dnsName(r.name)));
    valid(typeof row?.value==='string');
    let value=row.value.trim();
    if(expected.type==='TXT'){
      // Some providers display a long TXT record as adjacent quoted chunks.
      if(/^(?:"[^"]*" *)+$/.test(value))value=value.slice(1,-1).replace(/" *"/g,'');
      valid(!/["\r\n]/.test(value)&&/(^|;[ ]*)p=[A-Za-z0-9+/]+={0,2}(;|$)/.test(value));
    }else{
      value=dnsName(value);
      valid(value===expected.value);
    }
    return {...expected,value};
  });
}

export async function checkSender(input,resolver=new Resolver({timeout:3500,tries:2})){
  const rows=senderRecords(input);
  const results=await Promise.all(rows.map(async row=>{
    const {name,type,record}=row,host=name+'.'+domain;
    let state='MISMATCH';
    try{
      const answers=await resolver.resolve(host,type);
      if(!answers.length)state='MISSING';
      else if(answers.length===1){
        const value=type==='TXT'?answers[0].join(''):dnsName(answers[0]);
        if(value===row.value)state='MATCH';
      }
    }catch(err){
      state=['ENODATA','ENOTFOUND'].includes(err?.code)?'MISSING':'DNS_ERROR';
    }
    return {record,name,type,state};
  }));
  return {status:results.every(r=>r.state==='MATCH')?'DNS_MATCH_ONLY':'CHECK_REQUIRED',results};
}

if(import.meta.main){
  try{
    const text=await readFile('.stampy-local/resend-records.json','utf8');
    const report=await checkSender(JSON.parse(text));
    console.log(JSON.stringify(report));
    if(report.status!=='DNS_MATCH_ONLY')process.exitCode=1;
  }catch{
    console.error('Check .stampy-local/resend-records.json against docs/KR_STAGE_12_MAIL.md');
    process.exitCode=2;
  }
}
