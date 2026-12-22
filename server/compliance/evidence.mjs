import {verificationPolicy} from './verification.mjs';
import {consume} from '../intents.mjs';
import sharp from 'sharp';
import {randomUUID} from 'node:crypto';
import {one} from '../records.mjs';
import {FileResult,AfterCommit} from '../http-results.mjs';
import {requireThat,choice,uuid,text} from '../validation.mjs';
import {requirePermission} from '../admin-permissions.mjs';
import {random,forbidden} from '../auth/security.mjs';
import {access,owner,secure} from './common.mjs';

const limit=2*1024*1024;
export async function sanitize(b){
  const name=text(b.name,'name',120).normalize('NFKC');
  const mime=choice(b.type,'type',['image/jpeg','image/png']);
  requireThat(/^[\p{L}\p{N} _-]+\.(png|jpg|jpeg)$/iu.test(name)&&/\.png$/i.test(name)===(mime==='image/png'),
    '파일명에는 문자, 숫자, 공백, 밑줄과 하이픈만 사용하세요.',422,'FILENAME');
  requireThat(typeof b.data==='string'&&b.data.length<=Math.ceil(limit/3)*4,'파일은 2 MiB까지 가능합니다.',413,'SIZE');
  const data=Buffer.from(b.data,'base64');
  requireThat(data.length>0&&data.length<=limit&&data.toString('base64')===b.data,'파일 형식을 확인하세요.',422,'FORMAT');
  let clean;
  try{
    const image=sharp(data,{limitInputPixels:12000000,failOn:'warning'});
    const meta=await image.metadata();
    if('image/'+meta.format!==mime||(meta.pages??1)>1||/<script|<svg|javascript:|<html/i.test(data.toString('latin1')))throw Error();
    // Reconstruct a single raster, stripping metadata, names and trailing payloads.
    clean=await image.rotate().resize({width:2400,height:2400,fit:'inside',withoutEnlargement:true}).jpeg({quality:90}).toBuffer();
  }catch{requireThat(false,'단일 PNG 또는 JPEG 이미지 원본을 확인해 주세요.',422,'FORMAT')}
  requireThat(clean.length<=limit,'변환한 이미지가 너무 큽니다.',413,'SIZE');
  return clean;
}

export async function upload({tx,actor,b}){
  const org=owner(tx,actor),purpose=choice(b.purpose,'purpose',['certificate','authority']);
  await verificationPolicy(tx);
  const count=await one(tx,'SELECT count(*)::int AS n FROM private_evidence WHERE organization_id=$1 AND deleted_at IS NULL',[org]);
  requireThat(count.n<40,'저장 한도를 확인해 주세요.',429);
  const data=await sanitize(b),id=randomUUID();
  const encrypted=Buffer.from(tx.vault.encrypt('file:'+id,data),'base64');
  await consume(tx,tx.intent,'evidence');
  const key=await tx.vault.objects.put(encrypted,tx.intent);
  // Cleanup is driven by the durable reservation, never by a possibly lost COMMIT reply.
  await tx.query('INSERT INTO private_evidence(id,organization_id,created_by,object_key,purpose,size_bytes) VALUES($1,$2,$3,$4,$5,$6)',
    [id,org,actor.id,key,purpose,data.length]);
  await access(tx,actor.id,id,'evidence.upload');
  return {id,purpose};
}

async function fileFor(tx,actor,id){
  secure(tx);
  if(actor.role==='admin'){
    requirePermission(actor,'evidence.read');
    return one(tx,`SELECT e.* FROM private_evidence e WHERE e.id=$1 AND e.deleted_at IS NULL AND EXISTS(
      SELECT FROM verification_versions v WHERE v.organization_id=e.organization_id AND e.id=ANY(v.files) AND v.submitted_by IS NOT NULL)
      FOR UPDATE`,[uuid(id)]);
  }
  return one(tx,'SELECT * FROM private_evidence WHERE id=$1 AND organization_id=$2 AND deleted_at IS NULL FOR UPDATE',[uuid(id),owner(tx,actor)]);
}

export async function remove({tx,actor,m}){
  owner(tx,actor);
  const f=await fileFor(tx,actor,m[1]);
  requireThat(!f.held&&!(await tx.query('SELECT 1 FROM verification_versions WHERE $1=ANY(files)',[f.id])).rows.length,
    '신청에 사용했거나 보존 중인 증빙입니다.');
  return erase(tx,actor,[f]);
}
export async function erase(tx,actor,files){
  for(const f of files){
    await tx.query('UPDATE private_evidence SET deleted_at=now() WHERE id=$1',[f.id]);
    await access(tx,actor.id,f.id,'evidence.remove');
  }
  // Tombstone first. Dispatching physical removal is safe to retry after a process crash.
  return new AfterCommit(async db=>{
    for(const f of files){
      await tx.vault.objects.remove(f.object_key);
      await db.query('UPDATE private_evidence SET size_bytes=0 WHERE id=$1 AND deleted_at IS NOT NULL',[f.id]);
    }
    return {removed:files.length};
  });
}
export async function ticket({tx,actor,m}){
  const f=await fileFor(tx,actor,m[1]),token=random();
  await tx.query('DELETE FROM evidence_tickets WHERE expires_at<=now()');
  await tx.query("INSERT INTO evidence_tickets VALUES($1,$2,$3,now()+interval '60 seconds')",[tx.vault.digest(token),f.id,actor.id]);
  await access(tx,actor.id,f.id,'evidence.ticket');
  return {token};
}
export async function download({tx,actor,m,b}){
  const f=await fileFor(tx,actor,m[1]);
  const granted=await tx.query('DELETE FROM evidence_tickets WHERE digest=$1 AND file_id=$2 AND account_id=$3 AND expires_at>now() RETURNING file_id',
    [tx.vault.digest(text(b.token,'token',64)),f.id,actor.id]);
  forbidden(granted.rows.length);
  const data=await tx.vault.objects.get(f.object_key);
  const body=tx.vault.decrypt('file:'+f.id,data.toString('base64'),true);
  await access(tx,actor.id,f.id,'evidence.download');
  return new FileResult({body,type:'image/jpeg',filename:'evidence.jpg'});
}
