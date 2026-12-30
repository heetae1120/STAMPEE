import type { Suggestions } from '../data/related';
declare const __STAMPY_PHASE02__: boolean;
export const localCampaignMode = __STAMPY_PHASE02__ && document.querySelector('meta[name="stampy-phase02"][content="local"]') !== null;
export const stateLabels: Record<string,string> = {
  draft:'임시저장',pending:'검수 대기',changes:'보완 요청',approved:'승인 완료',scheduled:'모집 예정',open:'모집 중',closed:'모집 마감',
  selecting:'리뷰어 선정 중',experiencing:'체험 진행 중',reviewing:'리뷰 검수 중',completed:'완료',cancelled:'취소',archived:'보관',
  applied:'신청 완료',reserve:'예비 선정',selected:'선정',excluded:'선정 제외',preparing:'배송 준비',shipped:'배송 시작',
  received:'수령 확인',submitted:'검수 대기',rejected:'반려',no_show:'미방문',disputed:'분쟁 처리',request_schedule:'일정 변경 요청',shipping_info:'배송 정보 등록',
};
export const label=(value:string)=>stateLabels[value] ?? value;
export const channels={blog:'네이버 블로그',instagram:'인스타그램',youtube:'유튜브',shortform:'릴스·숏폼'};
export const premierNames={blog:'네이버 블로그 프리미어',instagram:'인스타그램 프리미어',youtube:'유튜브 프리미어'};
export const kinds={visit:'방문형',delivery:'배송형',editorial:'콘텐츠형'};
export const categories={restaurant:'음식점',cafe:'카페',beauty:'뷰티',culture:'문화',experience:'체험',offline:'오프라인',living:'생활용품',home:'홈데코',electronics:'디지털',food:'식품',fashion:'패션',other:'기타'};
export const timing={recruit_start:'모집 시작',recruit_end:'모집 마감',announce_at:'선정 발표',experience_start:'체험 시작',experience_end:'체험 종료',review_due:'리뷰 마감'};
export const timeKeys=Object.keys(timing) as (keyof typeof timing)[];
export type Kind=keyof typeof kinds;
export type ChannelKey=keyof typeof channels;
export interface Actor {owner?:boolean;verification?:string;id:string; nickname:string; role:'reviewer'|'business'|'admin'; organization_id?:string}
export interface Meta {stickers:{id:string;name:string}[]; organizations:{id:string;name:string}[]}
export interface DisclosureInfo {guides?:{channel:ChannelKey;guidance:string}[];terms?:{policy:string;version:string}[]}
export interface Campaign extends DisclosureInfo, Record<keyof typeof timing,string> {
  id:string; title:string; state:string; version:number; organization_id:string; kind:Kind; category:keyof typeof categories;
  related?:Suggestions;
  quota:number; stamps:number; sticker_id:string; channels:ChannelKey[]; applicants?:number; distanceKm?:number|null; mapEligible?:boolean;
  free_recruitment?:boolean; endingSoon?:boolean; newlyListed?:boolean;
  sharing?:{recipient:string;body:string;version:string;receipt:string};
  application?:{id:string;status:string}; applicationBlock?:string;
  details:{brand:string;venue:string;offering?:string;image:string;gallery:string[];offer:string;benefit:string;eligibility:string[];conditions:string[];
    mission:string[];keywords:string[];notices:string[];region:string;premierChannel?:keyof typeof premierNames;
    visit?:{address:string;latitude:number;longitude:number;naverUrl:string;hours:string;reservation:boolean;companions:number;excludedDays:number[];menu:string;extraCost:string};
    delivery?:{options:string[];method:string;expectedAt:string;feePayer:string}}
}
export interface Application extends DisclosureInfo {
 stamps?:number;usage?:{conditions:string;purpose:string;channel:string;expires_at:string};
 id:string; campaign_id:string; reviewer_id:string; nickname:string; status:string; channel:ChannelKey; channel_url:string;
 message:string; plan:string; availability:string; created_at:string; title:string; kind:Kind;
 mission:string[]; benefit?:string; campaign_state?:string; experience_state?:string; scheduled_at?:string; tracking?:string; schedule_request?:string; shipping_registered?:boolean;
 preferred_at?:string; public_profile?:{avatar:string;bio:string;region:string;categories:string[];links:{name:string;url:string;type:string}[];rank:string};
 review_id?:string; review_status?:string; revision?:number; review_reason?:string; review_due?:string; review_overdue?:boolean;
 content?:{url:string; additional:string[]; message:string; experienced:boolean;disclosed:boolean;missions:number[]};
 candidate?:{bookmarked:boolean;submitted_at:string|null};
 participated?:number; approved?:number; history?:{title:string;category:string;region?:string;review:string}[];
 decisions?:{revision:number;decision:string;reason:string}[];
}
export interface Audit {action:string;target:string;reason:string;actor_id:string;created_at:string}
export interface Ledger { id:string; account_id:string; amount:number; reason:string; created_at:string }
export interface Earned {account_id?:string;sticker_id:string;campaign_id:string;awarded_at:string}
export interface Notice {id:string;application_id?:string;kind:string;message:string;subject:string;read_at:string|null;created_at:string}
export interface Activity {applications:Application[];ledger:Ledger[];stickers:Earned[];balance:number}
export interface Management {campaign:Campaign;applicants:Application[];audit:Audit[]}
export interface Overview {totals:Record<string,number>;ledger:Ledger[];stickers:Earned[];audit:Audit[]}
export interface Report {title:string;state:string;quota:number;total:number;cancelled:number;selected:number;experienced:number;submitted:number;
 approved:number;stamps:number;completionRate:number|null;content:{channel:ChannelKey;url:string}[];byChannel:Record<string,number>;
 period:{start:string;end:string};publishedAt:string|null;completedAt:string|null}

export function displayTime(value:string) {
  return new Intl.DateTimeFormat('ko-KR',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Seoul'}).format(new Date(value));
}
export function localTime(value:string){return new Date(Date.parse(value)+9*3600000).toISOString().slice(0,16);}
export function asKst(value:string){return value ? value+'+09:00' : '';}
export function selected(values:FormDataEntryValue[]){return values.map(String);}
export function lines(value:FormDataEntryValue|null){return String(value??'').split('\n').map(x=>x.trim()).filter(Boolean);}

export class LocalError extends Error {
 constructor(public status:number,message:string,public fields:Record<string,string>,public code?:string){super(message);}
}
export async function api<T>(path:string, body?:unknown, method=body===undefined?'GET':'POST',signal?:AbortSignal):Promise<T> {
 const response=await fetch('/api/v1'+path,{method,signal,headers:body===undefined?{}:{'Content-Type':'application/json','X-Stampy':'1'},
   body:body===undefined?undefined:JSON.stringify(body)});
 const payload=await response.json();
 if(!response.ok)throw new LocalError(response.status,payload.error?.message??'처리 중 오류가 발생했어요.',payload.error?.fields??{},payload.error?.code);
 return payload.data;
}
