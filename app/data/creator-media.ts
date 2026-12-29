// Shared by the quick editor and server-side Premier eligibility checks.
// A normalized link is a declared public profile, never proof of ownership.
export type MediaType = 'blog' | 'instagram' | 'youtube';
export type MediaLink = {type:MediaType;name:string;url:string};

const hosts = {
  blog:['blog.naver.com','m.blog.naver.com'],
  instagram:['instagram.com','www.instagram.com','m.instagram.com'],
  youtube:['youtube.com','www.youtube.com','m.youtube.com']
};
const instagramRoutes = new Set(['about','accounts','api','challenge','developer','direct','directory','explore','legal','oauth','p','reel','reels','share','stories','tags','tv','web']);
const blogRoutes = new Set(['blog','feed','home','postlist','postview','prologue','search','section']);

function parseAddress(type:MediaType, value:string):string[] | null {
  // Capture the unmodified host and path first. URL would silently resolve "..",
  // encoded dot segments, backslashes and credentials before checking the path.
  const parts = /^(?:https?:\/\/)?([a-z0-9.-]+)\/([^?#]*?)(?:\?([^#]*))?(?:#.*)?$/i.exec(value);
  if (!parts || !hosts[type].includes(parts[1].toLowerCase())) return null;
  const query = new URLSearchParams(parts[3]);
  if (type==='blog' && [...query.keys()].some(key=>/^logno$/i.test(key))) return null;
  const path = parts[2].replace(/\/$/,'');
  if (type==='blog' && /^(?:PostList|BlogHome)\.naver$/i.test(path)) {
    const ids=query.getAll('blogId');
    return ids.length===1 ? ids : null;
  }
  try {
    return path.split('/').map(segment=>decodeURIComponent(segment).normalize('NFC'));
  } catch { return null; }
}

export function normalizeMedia(type:string, input:string):MediaLink|null {
  if ((type!=='blog' && type!=='instagram' && type!=='youtube') || typeof input!=='string' || input.length>1500) return null;
  const value=input.trim().normalize('NFC');
  if (!value || /[\s\\\p{Cc}\p{Cf}]/u.test(value)) return null;
  const address=value.includes('/');
  const parts=address?parseAddress(type,value):[value];
  if (!parts || !parts[0] || parts.some(part=>!part || part==='.' || part==='..')) return null;
  const handle = parts[0].replace(/^@/,'');
  if (type==='blog') {
    if (parts.length!==1 || !/^[A-Za-z0-9_][A-Za-z0-9_-]{1,49}$/.test(parts[0])) return null;
    const name=handle.toLowerCase();
    return blogRoutes.has(name)?null:{type,name,url:'https://blog.naver.com/'+name};
  }
  if (type==='instagram') {
    if (parts.length!==1 || !/^[a-zA-Z0-9_](?:[a-zA-Z0-9_.]{0,28}[a-zA-Z0-9_])?$/.test(handle) ||
        handle.includes('..') || instagramRoutes.has(handle.toLowerCase())) return null;
    const name=handle.toLowerCase();
    return {type,name:'@'+name,url:'https://www.instagram.com/'+name+'/'};
  }
  const base='https://www.youtube.com/';
  if (parts.length===2 && parts[0]==='channel' && /^UC[A-Za-z0-9_-]{22}$/.test(parts[1])) {
    return {type,name:parts[1],url:base+'channel/'+parts[1]};
  }
  // Legacy custom channel links and /user links are distinct from handles.
  const legacy=parts.length===2 && (parts[0]==='c' || parts[0]==='user');
  if (!legacy && (parts.length!==1 || (address && !parts[0].startsWith('@')))) return null;
  // Handles are case-insensitive. Never fold the channel ID itself.
  const id=legacy ? parts[1] : handle.toLowerCase().normalize('NFC');
  if (!/^[\p{L}\p{N}_][\p{L}\p{N}\p{M}._·-]{0,49}$/u.test(id) || id.length>70 || /[.·-]$/.test(id)) return null;
  return {type,name:legacy?id:'@'+id,url:base+(legacy?parts[0]+'/':'@')+encodeURIComponent(id)};
}
