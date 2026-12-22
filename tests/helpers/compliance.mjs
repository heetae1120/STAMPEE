import sharp from 'sharp';
import assert from 'node:assert/strict';

export const info={number:'0000000015',type:'individual',name:'가상 상점',representative:'가상 대표',address:'가상 주소',industry:'연습',category:'연습',
  contact:'가상 담당',phone:'000-0000-0000',email:'demo@example.test',authority:'가상 대표 권한',opened:'2020-01-01'};
export async function example(){
  const bytes=await sharp({create:{width:16,height:20,channels:3,background:'white'}}).png().toBuffer();
  return {name:'가상.png',purpose:'certificate',type:'image/png',data:bytes.toString('base64')};
}
export const base='/business/verification',consolePath='/admin/console/',review=consolePath+'verification/';
export async function inspect(ctx,id,who='ops'){
  const path='/evidence/'+id;
  const grant=await ctx.request(who,path+'/ticket',{});
  const file=await ctx.raw(who,path+'/download',grant);
  assert.equal(file.status,200);
  assert.equal(file.headers.get('cache-control'),'no-store');
  assert.equal((await sharp(Buffer.from(await file.arrayBuffer())).metadata()).format,'jpeg');
  await ctx.request(who,path+'/download',grant,403);
}
export async function verify(ctx,brand){
  const {request:r}=ctx;
  const path=review+brand.organization_id+'/decision';
  const {id}=await r('brand',base+'/files',await example());
  await r('brand',base+'/draft',{...info,files:[id],version:0});
  await r('brand',base+'/submit',{version:1,policy:'test-09b',consent:true});
  await r('ops',path,{action:'start',revision:1,version:2});
  await inspect(ctx,id);
  await r('ops',path,{action:'approve',revision:1,version:3,reason:'가상 수동 검수',certificate:true,authority:true,duplicate:true});
}
