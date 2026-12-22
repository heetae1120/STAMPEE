import {topics,transitions} from '../app/data/decisions.ts';
import {secure,rows} from './compliance/common.mjs';
import {audit} from './records.mjs';
import {choice,text,requireThat} from './validation.mjs';

export async function decisions(tx){
 const list=await rows(tx,'SELECT topic,version,state,reference,created_at FROM launch_decisions ORDER BY version DESC');
 return Object.keys(topics).map(topic=>{
   const history=list.filter(r=>r.topic===topic);
   return {topic,state:'pending',version:0,...history[0],history};
 });
}
export async function readDecisions({tx}){
 secure(tx);return decisions(tx);
}
export async function recordDecision({tx,actor,b}){
 secure(tx);
 const topic=choice(b.topic,'topic',Object.keys(topics));
 const previous=(await decisions(tx)).find(row=>row.topic===topic);
 const state=choice(b.state,'state',transitions[previous.state]);
 // References are versioned internal document numbers. No business or client data here.
 const reference=state==='draft'?text(b.reference,'reference',20):previous.reference;
 requireThat(/^DOC-[0-9]{1,10}$/.test(reference),'문서 번호를 확인해 주세요.',422,'REFERENCE');
 requireThat(b.version===previous.version,'최신 결정을 확인해 주세요.',409,'VERSION_CONFLICT');
 const version=previous.version+1;
 const added=await tx.query(`INSERT INTO launch_decisions(topic,version,state,reference,actor_id)
    VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING RETURNING version`,[topic,version,state,reference,actor.id]);
 requireThat(added.rows.length,'다른 변경이 있습니다.',409,'VERSION_CONFLICT');
 await audit(tx,actor.id,null,'decision.record',topic,'출시 정책 이력',{state,version,reference});
 return {version,state};
}
