import { api } from '../phase02/model';

export interface ConsoleSession {
 id:string; nickname:string; roles:{id:string;name:string;description:string}[]; permissions:string[]; labels:Record<string,string>;
}
export interface DashboardData {
 period:string; from:string|null; to:string; generatedAt:string;
 sections:Record<string,Record<string,number|Record<string,number>>>;
 recent:{id:string;actor_id:string|null;action:string;target:string;created_at:string}[]|null;
}
export const can=(session:ConsoleSession|undefined,...permissions:string[])=>!!session&&permissions.some(p=>session.permissions.includes(p));

export interface ConsoleSection {path:string;label:string;group:string;any:string[];superOnly?:boolean}
export const SECTIONS:ConsoleSection[]=[
 {path:'/admin',label:'대시보드',group:'운영',any:['dashboard.read']},
 ...(__HOSTED__?[
  {path:'/admin/members',label:'가입 회원',group:'운영',any:['privacy.manage'],superOnly:true},
  {path:'/admin/marketing',label:'마케팅 분석',group:'분석',any:['analytics.read']},
  {path:'/admin/operations',label:'시스템·연동 상태',group:'콘텐츠·설정',any:['settings.read']},
  {path:'/admin/orders',label:'주문·환불',group:'주문·재무',any:['finance.read']},
  {path:'/admin/finance',label:'매출·정산',group:'주문·재무',any:['finance.read']},
  {path:'/admin/commerce',label:'상품·쿠폰',group:'주문·재무',any:['commerce.manage']},
  {path:'/admin/verification',label:'사업자 인증',group:'검수·정책',any:['verification.review']},
  {path:'/admin/privacy',label:'개인정보 요청',group:'검수·정책',any:['privacy.manage']},
  {path:'/admin/retention',label:'보존 및 파기',group:'검수·정책',any:['retention.manage']},
  {path:'/admin/policies',label:'정책 관리',group:'검수·정책',any:['policy.manage']},
 ]:[]),
 {path:'/admin/inbox',label:'작업함',group:'운영',any:['inbox.read']},
 {path:'/admin/analytics',label:'분석 센터',group:'운영',any:['analytics.read']},
 {path:'/admin/campaigns',label:'캠페인 운영',group:'캠페인',any:['campaign.read']},
 {path:'/admin/premier',label:'프리미어 심사',group:'캠페인',any:['reviewer.policy']},
 {path:'/admin/reviewers',label:'리뷰어 운영',group:'캠페인',any:['reviewer.read']},
 {path:'/admin/business',label:'사업자 운영',group:'캠페인',any:['business.read','support.read']},
 {path:'/admin/rewards',label:'스탬프·리워드',group:'리워드·지원',any:['stamp.read','reward.read']},
 {path:'/admin/support',label:'고객지원·분쟁',group:'리워드·지원',any:['support.read','dispute.read']},
 {path:'/admin/content',label:__HOSTED__?'콘텐츠·SEO':'콘텐츠',group:'콘텐츠·설정',any:['cms.read']},
 {path:'/admin/settings',label:'운영 설정',group:'콘텐츠·설정',any:['settings.read']},
 {path:'/admin/permissions',label:'관리자 권한',group:'보안',any:['admin.permission.read']},
 {path:'/admin/audit',label:'감사 로그',group:'보안',any:['audit.read']},
 {path:'/admin/automation',label:'자동화',group:'보안',any:['automation.read']},
];

export const send=<T,>(path:string,body:unknown,method?:string)=>api<T>(path,body,method);
export const newKey=()=>crypto.randomUUID();
export const number=(value:unknown)=>typeof value==='number'?value.toLocaleString('ko-KR'):'-';
