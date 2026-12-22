import { useEffect, useState, type ReactNode } from 'react';
import { Skeleton, StateView } from '../components/system';
import { api, LocalError, type Campaign, type Application, type Management, type Report, type ChannelKey, type Kind } from '../phase02/model';

export interface DirectoryRecord {
 id:string; organization_id:string; brand_id?:string; version:number; verified?:boolean; map_approved?:boolean;
 profile:Record<string,string|number> & {name:string;category:string};
}
export interface Counts {applicants:number;selected:number;experienced:number;submitted:number;approved:number;unreviewed:number;visits:number;deliveries:number;pending_reviews:number}
export interface BusinessCampaign extends Omit<Campaign,'applicants'>,Counts {brand_id:string|null; venue_id:string|null}
export interface WorkApplication extends Application {
 completed:number; mission_rate:number|null; submitted_at?:string; candidate?:{bookmarked:boolean;submitted_at:string|null};
}
export interface BusinessDetail extends Management {campaign:BusinessCampaign;applicants:WorkApplication[]}
export interface Dashboard {
 campaigns:BusinessCampaign[];now:string;recent:{id:string;action:string;created_at:string;campaign_id:string;title:string}[];
 content:{id:string;title:string;channel:ChannelKey;url:string}[];
}
export interface BusinessReport extends Report {campaign:BusinessCampaign;competition:number|null;missionRate:number|null}
export interface Pricing {
 name:string;description:string;kinds:Kind[];channels:ChannelKey[];baseCount:number;extraCount:number;days:number;extraDays:number;features:string[];
 basePrice:number|null;reviewerPrice:number|null;extraDayPrice:number|null;
 channelPrices:Record<string,number|null>; supportPrices:Record<string,number|null>;
 productionPrices:Record<string,number|null>;servicePrices:Record<string,number|null>;
}
export interface Product {id:string;configuration:Pricing;active:boolean;sort_order:number;version:number}
export interface Estimate {input:unknown;version:number;productName:string;total:number|null;lines:{label:string;amount:number|null}[]; notice:string}
export interface Inquiry {
 id:string;kind:string;subject:string;message:string;state:string;campaign_title?:string;campaign_id?:string;organization_name?:string;created_at:string;
 replies:{message:string;created_at:string}[];contact?:{name:string;email:string};estimate?:Estimate;
}
export const inquiryKinds={new_campaign:'신규 체험단',service:'상품·비용',operation:'캠페인 운영',reviewer:'리뷰어',content:'리뷰 콘텐츠',venue:'매장 정보',report:'결과 보고서',other:'기타'};
export const inquiryStates={received:'접수 완료',checking:'확인 중',answered:'답변 완료',follow_up:'추가 확인 필요',closed:'종료'};
export const money=(value:number|null)=>value==null?'상담 필요':value.toLocaleString('ko-KR')+'원';
export const percent=(value:number|null)=>value==null?'집계 대기':new Intl.NumberFormat('ko-KR',{style:'percent',maximumFractionDigits:1}).format(value);
export const errorText=(error:unknown)=>error instanceof LocalError?error.message+(Object.keys(error.fields).length?' · '+Object.keys(error.fields).join(', '):''):'서버 연결을 확인해 주세요.';

export function useBusinessData<T>(path:string,revision=0){
 const [state,setState]=useState<{key:string;data?:T;error?:unknown}>({key:''});
 useEffect(()=>{
   if(!path)return;
   const controller=new AbortController();
   api<T>(path,undefined,'GET',controller.signal).then(data=>{if(!controller.signal.aborted)setState({key:path,data});},
     error=>{if(!controller.signal.aborted)setState({key:path,error});});
   return ()=>controller.abort();
 },[path,revision]);
 return state.key===path?state:{key:path};
}
// Loading shows a skeleton, errors show the server's message with a retry. Neither falls back to demo data.
export function DataState<T>({state,retry,children,rows=3}:{state:{data?:T;error?:unknown};retry?:()=>void;children:(data:T)=>ReactNode;rows?:number}){
 if(state.error){
   const denied=state.error instanceof LocalError&&(state.error.status===403||state.error.status===401);
   return <StateView compact kind={denied?'denied':'error'} level={3} title={denied?'이 화면을 볼 권한이 없어요':'정보를 불러오지 못했어요'}
     actions={retry&&!denied?<button className="btn btn-sm" onClick={retry}>다시 시도</button>:undefined}>{errorText(state.error)}</StateView>;
 }
 if(state.data===undefined)return <Skeleton rows={rows}/>;
 return <>{children(state.data)}</>;
}
export function Section({title,children}:{title:string;children:ReactNode}){
 return <section className="biz-panel"><h2>{title}</h2>{children}</section>;
}
export function saveCsv({filename,csv}:{filename:string;csv:string}){
 const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
 const link=document.createElement('a');link.href=url;link.download=filename;link.click();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}

// Korean names for campaign audit actions, shared by the dashboard and the campaign detail (Phase 08).
export const auditLabels:Record<string,string>={'campaign.create':'캠페인 등록','campaign.edit':'캠페인 수정','campaign.state':'캠페인 상태 변경',
 'application.apply':'신청 접수','application.cancel':'신청 취소','application.candidates':'선정 후보 제출','application.decision':'선정 처리',
 'application.note':'신청 메모','experience.state':'체험 진행','experience.schedule_request':'일정 변경 요청','review.submit':'리뷰 제출','review.decision':'리뷰 검수'};
