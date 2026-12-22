export const topics={
 entity:'사업자 정보', support:'고객지원·운영 시간', product:'모집 상품명', price:'건별 가격', tax:'부가세',
 capacity:'모집 인원', period:'모집 기간', options:'추가 옵션', coupon:'할인·쿠폰', shortage:'모집 미달',
 refund:'취소·환불', absence:'노쇼·미제출', liability:'귀책 기준', stamps:'스탬프 지급량',
 supply:'디지털 리워드 공급', budget:'보상 예산', privacy:'개인정보 보존', rights:'광고·콘텐츠 이용',
 region:'초기 지역', beta:'베타 목표'
};
export const stages={pending:'미결정',draft:'초안',review:'검토 중',approved:'승인',planned:'적용 예정',active:'적용 중',ended:'변경 또는 종료'};
export const transitions:Record<string,string[]>={
 pending:['draft'],draft:['review','ended'],review:['approved','draft','ended'],
 approved:['planned','ended'],planned:['active','ended'],active:['ended'],ended:['draft']
};
