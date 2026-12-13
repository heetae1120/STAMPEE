import assert from 'node:assert/strict';
import test from 'node:test';
import {publicReader} from '../server/search.mjs';

test('50 concurrent public reads share only the current lookup, release on failure and never reuse a completed result',async()=>{
 let queries=0,other=0;
 const read=publicReader(async()=>{queries++;if(queries===1)throw Error('temporary outage');return queries});
 const separate=publicReader(async()=>++other);
 const results=await Promise.allSettled(Array.from({length:50},()=>read()));
 assert.equal(queries,1);
 assert(results.every(r=>r.status==='rejected'));
 assert.deepEqual(await Promise.all([read(),read(),separate()]),[2,2,1]);
 assert.equal(await read(),3);
});
