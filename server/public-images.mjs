import {randomUUID} from 'node:crypto';
import {authorized} from './activation.mjs';
import {sanitize} from './compliance/evidence.mjs';

// Called only after the owning resource's write authorization and publication
// decision. No private area, arbitrary bucket, path, filename, or remote input.
export function publicImages(c,e,transport=fetch){
  return async(area,input)=>{
    if(!c.hosted||!(authorized(c,'publicImages')||c.mode==='staging'&&transport!==fetch)||
      c.selected.STORAGE!=='supabase'||!e.SUPABASE_SERVER_SECRET_KEY||!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(e.SUPABASE_URL)||
      !['campaign','logo','venue','reward'].includes(area))throw Error('Public image storage disabled');
    const bytes=await sanitize(input);
    const key=e.SUPABASE_SERVER_SECRET_KEY,path='/stampy-public/'+area+'/'+randomUUID()+'.jpg';
    const res=await transport(e.SUPABASE_URL+'/storage/v1/object'+path,{method:'POST',body:bytes,
      headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'image/jpeg'},
      redirect:'error',signal:AbortSignal.timeout(8000)});
    if(!res.ok)throw Error('Image not published');
    return e.SUPABASE_URL+'/storage/v1/object/public'+path;
  };
}
