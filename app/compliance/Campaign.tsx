import {channels,type Campaign} from '../phase02/model';
import {Check,policyUrl} from './Common';
const labels={benefit:'제공 품목·혜택과 비용 부담',eligibility:'신청 자격·모집 조건과 인원',dates:'모집·선정·체험·리뷰 기한',mission:'허용 채널과 체험 미션',
 disclosure:'광고·협찬 표시 안내',compensation:'스탬프와 추가 보상 안내',industry:'제한 업종과 상품 확인',misleading:'긍정 평가 강요·성과 보장·소비자 오인 없음',reuse:'콘텐츠 이용 조건'};
export const checks=(f:FormData)=>Object.fromEntries(Object.keys(labels).map(k=>[k,f.has(k)]));
export function Checklist(){
 return __HOSTED__?<fieldset><legend>캠페인 승인 시 모두 확인</legend>
  {Object.entries(labels).map(([name,text])=><Check key={name} name={name} text={text}/>)}
 </fieldset>:null;
}
export function Disclosure({item}:{item:Pick<Campaign,'guides'|'terms'>&{stamps?:number}}){
 if(!item.guides?.length)return null;
 return <div className="policy-flow">
  <strong>광고·협찬 표시</strong>
  <p>무상 제공 내역, 직접 부담한 비용과 추가 보상(승인 시 스탬프 {item.stamps}개)을 실제 조건에 맞게 알리고 솔직하게 작성하세요.</p>
  {item.guides.map(g=><p key={g.channel}>{channels[g.channel]} · {g.guidance}</p>)}
  <p>리뷰 URL 제출만으로 광고 재사용 권한이 생기지 않아요.</p>
  <details><summary>이 캠페인의 승인 시점 정책</summary>{item.terms?.map(t=><p key={t.policy}><a href={policyUrl(t.policy,t.version)}>{t.policy} · {t.version}</a></p>)}</details>
 </div>;
}
