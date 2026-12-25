// Kept separate from Campaign so a preview can never reach a bookmark or application form.
import type { MapItem } from '../api/demo';
export interface Visit {
  name: string; category: 'restaurant' | 'cafe'; district: string; address: string;
  lat: number; lng: number; placeId?: string; reviews?: number; month?: string;
  logo?: string; photo?: string; distanceKm?: number;
  brief?: { title: string; benefit: string; channels: string[]; mission: string[] };
}
export const visitId = (v:Visit) => 'visit:' + v.name;
export function naverPlace(v:Visit) {
  return v.placeId ? 'https://map.naver.com/p/entry/place/' + encodeURIComponent(v.placeId)
    : 'https://map.naver.com/p/search/' + encodeURIComponent(v.district+' '+v.name);
}
export function pin(v:Visit): MapItem {
  return {venue:{id:visitId(v), name:v.name, category:v.category, address:v.address,
    roadAddress:v.address, region:{sido:'서울',sigungu:v.district}, latitude:v.lat, longitude:v.lng,
    brandId:'', isVerified:false, verificationStatus:'demo', mapApproved:false, demo:true,
    naverPlaceUrl:naverPlace(v)}, campaigns:[], distanceKm:v.distanceKm};
}

const clean = (s:string) => s.toLowerCase().replace(/\s+/g,'');
export function filterVisits(list:Visit[], q:URLSearchParams, map:boolean) {
  if ((!map && q.get('kind') && q.get('kind')!=='visit') || q.get('view')==='recommended' ||
      ['state','window','eligibility','day','sticker','minStamps'].some(k=>q.get(k))) return [];
  const categories=(q.get('category')||'').split(',').map(c=>c.trim()).filter(Boolean);
  const region=clean(q.get('region')||''), term=clean(q.get('q')||''), channel=q.get('channel');
  const result=list.filter(v=>
    (!categories.length || categories.includes(v.category) || categories.includes('offline')) &&
    (!channel || v.brief?.channels.includes(channel)) &&
    (!region || clean('서울 '+v.district+' '+v.address).includes(region)) &&
    (!term || clean([v.name,v.address,v.district,v.category==='cafe'?'카페':'음식점 식당',v.brief?.title].join(' ')).includes(term)) &&
    (q.get('reviews')!=='5000' || (v.reviews??0)>=5000));
  if(q.get('sort')==='distance' && q.get('lat') && q.get('lng')) {
    const lat=Number(q.get('lat')), lng=Number(q.get('lng'));
    if(Math.abs(lat)<=90 && Math.abs(lng)<=180) {
      const rad=Math.PI/180;
      return result.map(v=>{
        const d=Math.sin((v.lat-lat)*rad/2)**2+Math.cos(lat*rad)*Math.cos(v.lat*rad)*Math.sin((v.lng-lng)*rad/2)**2;
        return {...v,distanceKm:12742*Math.asin(Math.sqrt(Math.min(d,1)))};
      }).sort((a,b)=>a.distanceKm-b.distanceKm);
    }
  }
  return result;
}

export function visitLink(query:URLSearchParams, updates:Record<string,string|null>) {
  const next=new URLSearchParams(query);
  for(const [k,v] of Object.entries(updates)) v ? next.set(k,v) : next.delete(k);
  return '/experiences'+(next.size?'?'+next:'');
}
