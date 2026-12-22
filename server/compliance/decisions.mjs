import {requirePermission} from '../admin-permissions.mjs';
import {audit} from '../records.mjs';
import {choice,requireThat,text} from '../validation.mjs';
import {rows,secure} from './common.mjs';

const topics=[
  ['operator','운영 주체와 문의 창구','상호, 책임 부서, 문의 방법, 답변 절차와 공지 채널'],
  ['verification','사업자 확인과 재심','제출 자료, 검수 근거, 점유 분쟁, 휴폐업, 재인증 주기와 이의 신청'],
  ['retention','보유와 파기','항목별 목적, 기산일, 기간, 예외, 탈퇴 후 처리와 백업 파기'],
  ['processing','처리 위탁과 제3자 제공','수탁자와 업무, 제공 대상, 전송 항목, 동의·거부 방법'],
  ['transfer','국외 이전','해당 여부, 이전 국가, 근거, 시점, 수단, 보관 기간과 거부 절차'],
  ['social','소셜 계정 처리','식별자, 연결 해제, 제공사 철회, 탈퇴 및 재가입'],
  ['campaign','무료 모집과 참여자 보호','모집 중단, 혜택 미제공, 리뷰 보완, 분쟁과 보상 처리'],
  ['marketing','선택 수신과 철회','발신 주체, 목적, 채널, 보관 기간과 수신 거부 방법']
];
const dependencies={
  service:['operator','campaign','social'],privacy:['operator','retention','processing','transfer','social'],
  marketing:['operator','marketing'],verification:['operator','verification','retention','processing','transfer'],
  brand:['operator','campaign','verification'],processing:['operator','processing','transfer'],
  sharing:['operator','processing'],campaign:['operator','campaign']
};
export const requirementsFor=policy=>dependencies[policy]??['operator'];
export async function decisionBook(tx){
  const history=await rows(tx,'SELECT * FROM operating_decisions ORDER BY topic,revision DESC');
  return topics.map(([topic,title,guide])=>({topic,title,guide,history:history.filter(r=>r.topic===topic)}));
}
export async function decidePolicy({tx,actor,b}){
  secure(tx);
  const action=choice(b.action,'action',['draft','approve','return']);
  requirePermission(actor,action==='draft'?'policy.manage':'policy.publish');
  const topic=choice(b.topic,'topic',topics.map(t=>t[0]));
  const reason=text(b.reason,'reason',500);
  await tx.query('SELECT pg_advisory_xact_lock(hashtext($1))',['decision:'+topic]);
  const [last]=await rows(tx,'SELECT * FROM operating_decisions WHERE topic=$1 ORDER BY revision DESC LIMIT 1',[topic]);
  requireThat((last?.revision??0)===b.revision,'검토 내용이 변경됐어요. 다시 확인하세요.',409,'VERSION_CONFLICT');
  const draft=action==='draft';
  if(!draft)requireThat(last?.state==='draft','검토할 초안이 없습니다.');
  const content=draft?text(b.content,'content',4000):last.content;
  const reference=draft?text(b.reference,'reference',14):last.reference;
  requireThat(/^DOC-[0-9]{1,10}$/.test(reference),'근거 문서 번호는 DOC- 다음에 숫자로 입력하세요.',422,'REFERENCE');
  const author=draft?actor.id:last.author;
  if(action==='approve'){
    requireThat(!tx.runtime?.hosted||author!==actor.id,'작성자와 다른 승인자가 확인해야 합니다.',403,'SEPARATION');
    requireThat(!/\[\[|\]\]|미확정|검토 중|미정/.test(content+reference),'미확정 항목을 정리하세요.',409,'POLICY_INCOMPLETE');
  }
  const state=draft?'draft':action==='approve'?'approved':'returned',revision=b.revision+1;
  await tx.query(`INSERT INTO operating_decisions(topic,revision,state,content,reference,reason,author,actor_id)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,[topic,revision,state,content,reference,reason,author,actor.id]);
  await audit(tx,actor.id,null,'policy.decision.'+action,topic,'운영 기준 검토',{state,revision,requestId:tx.requestId});
  return {revision,state};
}

// Lock in a fixed order. A published version keeps the exact references it was approved against.
export async function decisionSnapshot(tx,policy){
  const required=[...requirementsFor(policy)].sort();
  for(const topic of required)await tx.query('SELECT pg_advisory_xact_lock(hashtext($1))',['decision:'+topic]);
  const items=await rows(tx,`SELECT DISTINCT ON(topic) topic,state,revision FROM operating_decisions
    WHERE topic=ANY($1::text[]) ORDER BY topic,revision DESC`,[required]);
  requireThat(items.length===required.length&&items.every(r=>r.state==='approved'),
    '관련 운영 기준을 먼저 승인하세요.',409,'POLICY_INCOMPLETE');
  return Object.fromEntries(items.map(r=>[r.topic,r.revision]));
}
