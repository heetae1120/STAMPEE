import {verify} from './compliance.mjs';
import {lab} from './identity.mjs';
import {checks} from '../../server/compliance/campaigns.mjs';
export const desk='/admin/console/commerce/',shop='/business/commerce/';
export async function directory(ctx){
 const r=ctx.request;
 const brand=await r('brand','/business/directory/brands',{name:'가상 브랜드',category:'cafe'});
 const venue=await r('brand','/business/directory/venues',{brand_id:brand.id,name:'가상 매장',category:'cafe',address:'가상 주소',region:'서울',latitude:37.51,longitude:127.02,hours:'11~18'});
 await r('ops','/admin/business-venues/'+venue.id+'/verification',{version:venue.version,verified:true,map_approved:false,reason:'모의 검토'});
 return {brand_id:brand.id,venue_id:venue.id};
}
export const reviewChecks=Object.fromEntries(checks.map(k=>[k,true]));
export async function approve(ctx,over={}){
 const r=ctx.request;
 const c=await r('brand','/business/campaigns',ctx.draft({...ctx.location,...over}));
 const pending=await r('brand','/business/campaigns/'+c.id+'/submit',{version:c.version,reason:'검토 요청'});
 return r('ops','/manage/campaigns/'+c.id+'/state',{version:pending.version,state:'approved',reason:'검토',checks:reviewChecks});
}
export async function setup(t){
 const ctx=await lab(t);
 ctx.brand=await ctx.member('brand','business');
 await ctx.admin();await verify(ctx,ctx.brand);
 ctx.location=await directory(ctx);
 await ctx.request('ops',desk+'samples',{});
 return ctx;
}
export async function offer(ctx,c,coupon=''){
 const q=await ctx.request('brand',shop+'quote',{campaign:c.id,product:'STARTER',coupon});
 return {quote:q.id,amount:q.snapshot.total,accept:true};
}
export async function prepare(ctx,c,coupon=''){
 const o=await ctx.request('brand',shop+'orders',await offer(ctx,c,coupon));
 const path=shop+'orders/'+o.id;
 const payment=o.state==='promotion'?null:await ctx.request('brand',path+'/checkout',{});
 return {o,path,payment};
}
export async function pay(ctx,c){
 const {o,path,payment}=await prepare(ctx,c);
 await ctx.request('brand',shop+'confirm',payment);
 return ctx.request('brand',path);
}
