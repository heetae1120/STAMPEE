import http from 'node:http';
import {hostedOrigin} from '../server/config.mjs';

// Docker's probe must fail closed without reflecting HTML errors, headers or
// malformed provider responses into container logs.
export async function healthy(e){
  try{
    const host=new URL(hostedOrigin(e)).host;
    const res=await new Promise((resolve,reject)=>{
      http.get({host:'127.0.0.1',port:e.PORT||3000,path:'/api/v1/health',
        signal:AbortSignal.timeout(4000),headers:{host}},resolve).on('error',reject);
    });
    if(res.statusCode!==200){res.destroy();return false}
    let raw='';
    for await(const chunk of res){
      if(raw.length+chunk.length>2048)return false;
      raw+=chunk;
    }
    const {data}=JSON.parse(raw);
    if(e.STAMPEE_STANDBY==='true')return data?.status==='ok'&&data.mode==='standby'&&data.database===0;
    return data?.status==='ok'&&data.database===1&&data.mode===e.APP_ENV;
  }catch{return false}
}
if(import.meta.main&&!await healthy(process.env))process.exitCode=1;
