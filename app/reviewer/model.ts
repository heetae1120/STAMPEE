import {notificationGroup} from '../data/notification-groups';
import { displayTime, label, type Activity, type Application, type Campaign, type Kind } from '../phase02/model';

export interface ReviewerProfile {
 revision:string|null;
 nickname:string; avatar:string; bio:string; region:string; categories:string[]; kinds:string[]; channels:string[];
 weekdays:number[]; links:{type:string;name:string;url:string}[]; share:boolean; muted:string[]; restricted:boolean;
}
export interface Level {level:number;name:string;benefits:string;completed:number;approved:number;on_time:number;mission:number;max_issues:number}
export interface Achievement {id:string;name:string;description:string;image:string;metric:string;threshold:number;active:boolean;progress:number;awarded_at?:string}
export interface Stats {
 applications:number;selected:number;completed:number;approved:number;issues:number;missionRate:number|null;onTimeRate:number|null;
 stamps:number;stickers:number;byCategory:Record<string,number>;byChannel:Record<string,number>;byKind:Record<string,number>;byMonth:Record<string,number>;
 completedRows:{id:string;title:string;category:string;kind:Kind;channel:string;brand:string;date:string;month:string;links:string[]}[];
}
export interface ReviewerData extends Activity {
 notificationsEnabled:boolean;
 stampTotals:Record<'earn'|'spend'|'refund'|'adjust'|'legacy_adjust',number>;
 profile:ReviewerProfile;stats:Stats;
 growth:{rank:Level;levels:Level[];next:{name:string;missing:Record<string,number>}|null;achievements:Achievement[];
 history:{id:string;old_level:number;new_level:number;changed_at:string}[]};
}
export interface ReviewInput {url:string; additional:string[];message:string;missions:number[];experienced:boolean;disclosed:boolean}
export interface ApplicationDetail extends Application {
 details:Campaign['details']; announce_at:string; recruit_end:string; review_due:string; brand:string;
 preferred_at?:string; shipping?:{name:string;address:string;phone:string}; draft?:ReviewInput;
}
export interface SavedCampaign {id:string;title:string;kind:Kind;category:string;state:string;recruit_end:string;benefit:string}
export interface RecommendedCampaign extends Campaign {reasons:string[];eligibility:string|null}
export interface CalendarEvent {id:string;type:string;name:string;at:string;title:string;application_id:string;conflict:boolean}
export interface ReviewerCase {id:string;nickname:string;title?:string;kind:string;subject:string;message:string;state:string;created_at:string;
 replies:{message:string;created_at:string;reviewer:boolean}[]}
export const caseKinds={application:'신청',selection:'선정',visit_schedule:'방문 일정',venue:'방문·매장 문제',shipping:'배송',product:'상품 이상',
 mission:'리뷰 미션',unfair:'부당한 리뷰 요구 신고',stamps:'스탬프',rewards:'리워드',other:'기타'};
export const caseStates={received:'접수 완료',checking:'확인 중',more_info:'추가 정보 요청',answered:'답변 완료',resolved:'해결 완료'};
export const groups={activity:'활동',rewards:'보상과 업적',discovery:'찜한 체험단',announcements:'공지'};
export const noticeGroup=(kind:string)=>notificationGroup(kind)??'activity';
export const week=Array.from('일월화수목금토');
export const datesInKst=(value:string)=>new Date(Date.parse(value)+9*3600000).toISOString().slice(0,10);
export const timeOr=(value?:string)=>value?displayTime(value):'일정 확인 중';
export function stage(a:Application) {
 if(a.campaign_state==='cancelled'||a.status==='cancelled')return '취소';
 if(a.status==='reserve')return '예비 선정';
 if(a.status==='excluded')return '선정 제외';
 if(a.experience_state==='no_show'||a.experience_state==='disputed'||a.review_status==='rejected')return '미이행·검토';
 if(a.review_status==='approved')return a.campaign_state==='completed'||a.campaign_state==='archived'?'활동 완료':'최종 승인';
 if(a.review_overdue)return '리뷰 마감';
 if(a.review_status==='changes')return '리뷰 보완 요청';
 if(a.review_status==='submitted')return '리뷰 검수 중';
 if(a.experience_state==='completed')return '리뷰 작성 대기';
 if(a.status==='selected'&&a.experience_state==='scheduled')return '체험 예정';
 if(a.status==='selected')return a.campaign_state==='experiencing'&&a.experience_state&&a.experience_state!=='pending'?'체험 진행':'선정 완료';
 if(a.campaign_state==='closed'||a.campaign_state==='selecting')return '선정 대기';
 return '신청 완료';
}
export const progressLabel=(value:string)=>({pending:'일정 확인 중',scheduled:'일정 확정',completed:'체험 완료'}[value]??label(value));

export function reviewTime(a:Application){
 if(!a.review_due||a.status!=='selected'||(a.review_status&&a.review_status!=='changes'))return '';
 const clock=document.querySelector<HTMLMetaElement>('meta[name="stampy-journey"]')?.content;
 const ms=Date.parse(a.review_due)-(clock?Date.parse(clock):Date.now());
 if(!Number.isFinite(ms))return '';
 if(ms<=0||a.review_overdue)return '마감 지남';
 return ms>86400000?`리뷰 마감까지 ${Math.ceil(ms/86400000)}일`:`리뷰 마감까지 ${Math.ceil(ms/3600000)}시간`;
}
