import {requireThat,choice} from '../validation.mjs';

// Manual review is always required. Only normalized result codes leave this boundary.
export function registry(c,e,transport=fetch){
  const name=e.BUSINESS_LOOKUP_PROVIDER||'disabled';
  if(name==='mock'&&c.mode==='test'&&!c.hosted){
    return {name,async lookup(operation,info){
      choice(operation,'operation',['status','validate']);
      // Synthetic scenarios are selected exclusively on the server, never from a decision payload.
      if(operation==='status')return info?.name==='가상 폐업 상점'?'mock_closed':'mock_active';
      return info?.name==='가상 불일치 상점'?'mock_mismatch':'mock_match';
    }};
  }
  if(transport===fetch||name!=='nts'||!c.hosted||c.mode!=='staging'||!e.NTS_SERVICE_KEY||e.NTS_LOOKUP_ENABLED!=='true')
    return {name:'disabled',lookup:async()=>requireThat(false,'외부 조회 설정이 필요합니다. 수동 검수는 가능합니다.',503,'NOT_CONFIGURED')};
  return {name,async lookup(operation,info){
    choice(operation,'operation',['status','validate']);
    const url=new URL('https://api.odcloud.kr/api/nts-businessman/v1/'+operation);
    url.searchParams.set('serviceKey',e.NTS_SERVICE_KEY);
    const body=operation==='status'?{b_no:[info.number]}:
      {businesses:[{b_no:info.number,start_dt:info.opened.replaceAll('-',''),p_nm:info.representative,b_nm:info.name}]};
    try{
      const response=await transport(url,{method:'POST',signal:AbortSignal.timeout(5000),redirect:'error',
        headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
      if(!response.ok)return 'unavailable';
      const result=await response.json(),data=result.data?.[0];
      if(result.status_code!=='OK'||data?.b_no!==info.number)return 'unknown';
      return operation==='status'?({'01':'active','02':'paused','03':'closed'}[data.b_stt_cd]??'unknown'):
        data.valid==='01'?'match':data.valid==='02'?'mismatch':'unknown';
    }catch(error){return error.name==='TimeoutError'?'timeout':'unavailable'}
  }};
}
