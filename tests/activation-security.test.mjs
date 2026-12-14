import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import sharp from 'sharp';
import {config} from '../server/config.mjs';
import {identityProvider} from '../server/auth/provider.mjs';
import {approvedPolicies,signupReady} from '../server/auth/index.mjs';
import {reserve,consume,recoverIdentities,recoverObject} from '../server/intents.mjs';
import {evidenceStorage} from '../server/storage.mjs';
import {publicImages} from '../server/public-images.mjs';
import {isolated} from './helpers/postgres.mjs';
import {signup} from './helpers/identity.mjs';

const age=db=>db.exec("UPDATE external_intents SET created_at=now()-interval '2 hours'");
test('development terms cannot authorize hosted enrollment even with public flags',async t=>{
  const db=await isolated(t);
  assert.equal(await db.transaction(approvedPolicies),false);
  assert.equal(await signupReady(db,{mode:'production',hosted:true},{PUBLIC_SIGNUP_ENABLED:'true'}),false);
});
test('recover only a reservation-bound local GoTrue user after internal rollback',async t=>{
  const db=await isolated(t),provider=identityProvider(config(),process.env);
  const id=await reserve(db,'identity'),b=signup();
  await assert.rejects(db.transaction(async tx=>{
    await consume(tx,id,'identity');
    await provider.create(b.email,b.password,false,id);
    throw Error('interrupted');
  }),/interrupted/);
  await age(db);
  assert.equal((await recoverIdentities(db,{...provider,removeTestReservation:null})).review,1);
  assert.equal((await recoverIdentities(db,provider)).removed,1);
  assert.equal((await provider.matchReservations(new Set([id]))).size,0);
  assert.equal((await recoverIdentities(db,provider)).removed,0);
});
test('failed object commit is cleaned up exactly once, committed reservation stays consumed',async t=>{
  const db=await isolated(t),objects=evidenceStorage(config(),process.env);
  const id=await reserve(db,'evidence'),other=await reserve(db,'evidence');
  await db.transaction(tx=>consume(tx,other,'evidence'));
  await objects.put(Buffer.from(randomUUID()),id);
  assert.equal(await recoverObject(db,objects),false);
  await age(db);
  assert.equal(await recoverObject(db,objects),true);
  await assert.rejects(objects.get(id),{code:'ENOENT'});
  assert.equal(await recoverObject(db,objects),false);
});
test('public raster publishing re-encodes and never accepts private keys, paths or disguised data',async()=>{
  const c={hosted:true,mode:'staging',selected:{STORAGE:'supabase'}},e={SUPABASE_URL:'https://fixture.supabase.co',SUPABASE_SERVER_SECRET_KEY:randomUUID()};
  const publish=publicImages(c,e,async(url,options)=>{
    assert(url.includes('/object/stampy-public/'));
    const meta=await sharp(options.body).metadata();
    assert.equal(meta.format,'jpeg');assert.equal(meta.exif,undefined);
    return new Response();
  });
  const png=await sharp({create:{width:5,height:5,channels:3,background:'white'}}).withMetadata().png().toBuffer();
  const input={name:'photo.png',type:'image/png',data:png.toString('base64')};
  for(const area of ['campaign','logo','venue','reward'])assert((await publish(area,input)).includes('/public/stampy-public/'+area+'/'));
  for(const area of ['evidence','../logo'])await assert.rejects(publish(area,input));
  await assert.rejects(publish('logo',{...input,data:Buffer.from('<svg/>').toString('base64')}));
  await assert.rejects(publicImages({...c,mode:'production'},e)('logo',input));
});
