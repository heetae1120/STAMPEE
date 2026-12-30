import test from 'node:test';
import assert from 'node:assert/strict';
import {request} from 'node:http';
import {once} from 'node:events';
import {createAppServer} from '../server/http.mjs';
import {visitExamples} from '../server/staging-visits.mjs';
import {filterVisits, pin, visitLink} from '../app/phase02/visits.ts';

const origin='https://stampy-staging.onrender.com';
const filter=(s,map=false)=>filterVisits(visitExamples,new URLSearchParams(s),map);

test('Seoul previews use 250 unique names, ten per district, and never a real campaign',()=>{
  assert.equal(new Set(visitExamples.map(v=>v.name)).size,250);
  assert.equal(visitExamples.length,250);
  const districts=new Set(visitExamples.map(v=>v.district));
  assert.equal(districts.size,25);
  for(const d of districts)for(const category of ['restaurant','cafe']){
    assert.equal(filter('region='+d+'&category='+category).length,5,d+' '+category);
  }
  for(const v of visitExamples){
    const {venue,campaigns}=pin(v);
    assert.ok(venue.demo && !venue.isVerified && !venue.mapApproved && !campaigns.length);
    assert.ok(venue.latitude>37.4 && venue.latitude<37.72 && venue.longitude>126.77 && venue.longitude<127.2);
    assert.equal(new URL(venue.naverPlaceUrl).hostname,'map.naver.com');
  }
});
test('Visit filtering, distance, and detail links preserve the original search',()=>{
  assert.equal(filter('kind=visit').length,250);
  assert.equal(filter('category=offline').length,250);
  assert.equal(filter('category=cafe,restaurant,food').length,250);
  assert.equal(filter('category=cafe').length,125);
  assert.equal(filter('q=스타벅스').length,25);
  assert.equal(filter('reviews=5000',true).length,56);
  assert.equal(filter('q=마이트%20피자').length,1);
  assert.equal(filter('sort=distance&lat=37.5960897&lng=126.9138359')[0].distanceKm,0);
  for(const s of ['kind=delivery','category=beauty','state=open','day=1','view=recommended','window=new','channel=youtube','q=없는가게이름'])assert.equal(filter(s).length,0,s);
  const back=new URLSearchParams('region=은평구&view=map');
  const detail=visitLink(back,{visit:'마이트피자'});
  assert.equal(visitLink(new URL(detail,origin).searchParams,{visit:null}),'/experiences?'+back);
});

test('Dataset is read-only, only on the intended staging host, with no database writes',async t=>{
  for(const opts of [{},{mode:'production'},{origin:'https://other.invalid'},{privateBeta:true}]){
    const runtime={hosted:true,mode:'staging',origin,...opts};
    const server=createAppServer({native:true},{mode:runtime.mode,runtime});
    server.listen(0,'127.0.0.1');
    await once(server,'listening');
    t.after(()=>server.close());
    function read(method){
      return new Promise((resolve,reject)=>{
        const r=request({host:'127.0.0.1',port:server.address().port,path:'/assets/staging-visits.json',method,
          headers:{host:new URL(runtime.origin).host}},res=>{
            let s='';res.on('data',d=>s+=d);res.on('end',()=>resolve({status:res.statusCode,data:JSON.parse(s)}));
          });
        r.on('error',reject);r.end();
      });
    }
    const r=await read('GET');
    if(Object.keys(opts).length)assert.equal(r.status,404);
    else {assert.equal(r.status,200);assert.deepEqual(r.data,visitExamples);}
    assert.equal((await read('POST')).status,405);
  }
});
