import {authorized} from './activation.mjs';
import {randomUUID,createHmac,timingSafeEqual,randomBytes} from 'node:crypto';
import {mkdir,writeFile,readFile,unlink} from 'node:fs/promises';
import {join} from 'node:path';

const images=['campaign','logo','venue','reward'];
const privateAreas=['evidence','support','report'];
const valid=/^[a-f0-9-]{36}$/;
const deny=()=>{throw Error('Storage access denied')};

// Actor and object descriptor come from trusted server-side state. The requester
// may present an opaque ID but cannot choose ownership, visibility or privileges.
export function localStorage(root){
  const key=randomBytes(32);
  async function meta(id){
    if(typeof id!=='string'||!valid.test(id))deny();
    return JSON.parse(await readFile(join(root,id+'.json'),'utf8'));
  }
  function check(actor,m,write=false){
    if((write||!images.includes(m.area)) && actor?.id!==m.owner && !actor?.permissions?.includes('storage.manage'))deny();
  }
  const mac=(id,expires)=>createHmac('sha256',key).update(id+':'+expires).digest();
  return {
    async put(actor,area,type,data){
      if(!actor?.id||!Buffer.isBuffer(data)||!data.length||data.length>8*1024*1024)deny();
      if(![...images,...privateAreas].includes(area))deny();
      const mime=data.subarray(0,8).toString('hex')==='89504e470d0a1a0a'?'image/png':
        data.subarray(0,3).toString('hex')==='ffd8ff'?'image/jpeg':
        data.subarray(0,5).toString()==='%PDF-'?'application/pdf':null;
      if(!mime||type!==mime||(images.includes(area)&&mime==='application/pdf')||
         (area==='report'&&mime!=='application/pdf'))deny();
      const id=randomUUID();
      await mkdir(root,{recursive:true,mode:0o700});
      await writeFile(join(root,id),data,{flag:'wx',mode:0o600});
      await writeFile(join(root,id+'.json'),JSON.stringify({owner:actor.id,area,type}),{flag:'wx',mode:0o600});
      return id;
    },
    async get(actor,id){
      check(actor,await meta(id));
      return readFile(join(root,id));
    },
    async sign(actor,id,ttl=60){
      check(actor,await meta(id));
      if(!Number.isInteger(ttl)||ttl<1||ttl>300)deny();
      const expires=Date.now()+ttl*1000;
      return '/private/'+id+'?expires='+expires+'&sig='+mac(id,expires).toString('hex');
    },
    async download(path){
      const u=new URL(path,'https://local.invalid');
      const id=u.pathname.slice('/private/'.length);
      const expires=Number(u.searchParams.get('expires'));
      const sig=Buffer.from(u.searchParams.get('sig')||'','hex');
      if(!valid.test(id)||!Number.isSafeInteger(expires)||expires<=Date.now()||sig.length!==32||!timingSafeEqual(sig,mac(id,expires)))deny();
      return readFile(join(root,id));
    },
    async remove(actor,id){
      check(actor,await meta(id),true);
      await unlink(join(root,id));
      await unlink(join(root,id+'.json'));
    }
  };
}

// Separate namespace for encrypted business evidence. No public URL or anonymous reads.
export function evidenceStorage(c,e,root=(c.journey?.dir??'.stampy-local')+'/private-evidence',transport=fetch){
  const idPath=id=>{if(!valid.test(id))deny();return join(root,id)};
  if(!c.hosted&&c.mode==='test')return {
    configured:true,
    async put(bytes,id=randomUUID()){
      await mkdir(root,{recursive:true,mode:0o700});
      await writeFile(idPath(id),bytes,{flag:'wx',mode:0o600});
      return id;
    },
    get:id=>readFile(idPath(id)),
    remove:id=>unlink(idPath(id)).catch(error=>{if(error.code!=='ENOENT')throw error})
  };
  const project=c.target?.project,key=e.SUPABASE_SERVER_SECRET_KEY;
  const injected=c.mode==='staging'&&process.env.NODE_TEST_CONTEXT&&transport!==fetch;
  if(c.hosted&&(transport===fetch?authorized(c,'evidence'):injected)&&c.selected.STORAGE==='supabase'&&e.EVIDENCE_STORAGE_APPROVED==='true'
      &&key&&key!==e.SUPABASE_PUBLISHABLE_KEY&&project===e.SUPABASE_URL&&/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(project)){
    // Opaque Supabase keys belong in apikey only. Legacy role JWTs also use Bearer.
    const headers=key.startsWith('sb_')?{apikey:key}:{apikey:key,Authorization:'Bearer '+key};
    const bucket='stampy-private';
    const checkBucket=async()=>{
      try{
        const response=await transport(project+'/storage/v1/bucket/'+bucket,{
          method:'GET',headers:{...headers},redirect:'error',signal:AbortSignal.timeout(5000)});
        if(response.ok){
          const data=await response.json();
          if(data?.id===bucket&&data.name===bucket&&data.public===false)return true;
        }
      }catch{
        // Discard provider details, including any reflected credentials.
      }
      deny();
    };
    const request=async(method,id,body)=>{
      idPath(id);
      // A private beta bucket may have changed since the last request. Preserve
      // deletion for already tombstoned files even if visibility has changed.
      if((c.privateBeta||c.publicSocial)&&method!=='DELETE')await checkBucket();
      const res=await transport(project+'/storage/v1/object/'+bucket+'/evidence/'+id,{
        method,body,headers:{...headers,'Content-Type':'application/octet-stream'},
        redirect:'error',signal:AbortSignal.timeout(8000)});
      if(!res.ok&&!(method==='DELETE'&&res.status===404))deny();
      if(method==='GET')return Buffer.from(await res.arrayBuffer());
    };
    return {configured:true,checkBucket,async put(bytes,id=randomUUID()){await request('POST',id,bytes);return id},
      get:id=>request('GET',id),remove:id=>request('DELETE',id)};
  }
  return {configured:false,put:deny,get:deny,remove:deny};
}
