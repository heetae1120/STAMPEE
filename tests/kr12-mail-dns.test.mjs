import test from 'node:test';
import assert from 'node:assert/strict';
import {checkSender,senderRecords} from '../scripts/kr12-mail-dns.mjs';

const domain='stampee.co.kr';
const dkim={record:'DKIM',type:'TXT',name:'resend._domainkey',value:'"p=QUJD""REVG"'};
const send={record:'SPF',type:'CNAME',name:'send',value:'send.forge.rmta.net.'};
const rsend={record:'SPF',type:'CNAME',name:'rsend',value:'rsend-apne1.forge.rmta.net.'};
const input={name:domain,records:[rsend,dkim,send]};
const answer={
  'resend._domainkey.stampee.co.kr':[['p=QU','JDREVG']],
  'send.stampee.co.kr':['SEND.FORGE.RMTA.NET'],
  'rsend.stampee.co.kr':[rsend.value]
};
const resolver=(overrides={})=>({resolve:async(host,type)=>{
  const result=Object.hasOwn(overrides,host)?overrides[host]:answer[host];
  if(result instanceof Error)throw result;
  assert.equal(type,host.startsWith('resend.')?'TXT':'CNAME');
  return result;
}});

test('KR12 · 도쿄 발신용 세 항목을 이름과 유형으로 대조하며 레코드 원문은 출력하지 않는다',async()=>{
  const records=[{...send,name:'Send.STAMPEE.co.kr.'},rsend,dkim,{record:'DMARC',type:'TXT',name:'_dmarc'}];
  const report=await checkSender({...input,records},resolver());
  assert.equal(report.status,'DNS_MATCH_ONLY');
  assert.equal(report.results.length,3);
  assert(report.results.every(r=>r.state==='MATCH'));
  assert(!JSON.stringify(report).includes('p='));
  assert(!JSON.stringify(report).includes('rmta.net'));
});

test('KR12 · 한쪽 CNAME 누락, 중복, 다른 리전 또는 잘못된 DKIM은 DNS 조회 전 중단한다',async()=>{
  let calls=0;
  const noQuery={resolve:()=>{calls++}};
  for(const records of [
    [dkim,rsend],[dkim,send],[rsend,send],[send,dkim,send],[dkim,send,rsend,rsend],
    [dkim,send,{...rsend,value:'rsend-us.forge.rmta.net'}],
    [dkim,rsend,{...send,name:'www'}],[dkim,rsend,{...send,type:'MX'}],
    [send,rsend,{...dkim,value:'p=BEGIN[...]END'}],
    [send,rsend,{...dkim,name:'resend._domainkey.example.org'}]
  ])await assert.rejects(checkSender({...input,records},noQuery),/INVALID_RECORDS/);
  assert.throws(()=>senderRecords({...input,name:'example.org'}),/INVALID_RECORDS/);
  assert.equal(calls,0);
});

test('KR12 · DNS 누락, 시간 초과, 중복 응답과 불일치를 성공과 구분한다',async()=>{
  for(const row of input.records){
    for(const [value,state] of [
      [Object.assign(new Error('test'),{code:'ENOTFOUND'}),'MISSING'],
      [Object.assign(new Error('test'),{code:'ETIMEOUT'}),'DNS_ERROR'],
      [[], 'MISSING'],[[1,2],'MISMATCH'],[row.type==='TXT'?[['p=QUJD']]:['wrong.example.org.'],'MISMATCH']
    ]){
      const report=await checkSender(input,resolver({[row.name+'.'+domain]:value}));
      assert.equal(report.status,'CHECK_REQUIRED');
      assert.equal(report.results.find(r=>r.name===row.name).state,state);
    }
  }
});
