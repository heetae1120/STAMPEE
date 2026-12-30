import { useEffect, useRef } from 'react';
import { Related } from '../components/Related';
import { RelatedPlaces } from '../components/map/RelatedPlaces';
import { examples, visitUrl } from '../data/seoul-map';
import { venueCategoryLabel } from '../data/catalog';
import { NaverExperienceMap } from '../components/map/NaverExperienceMap';
import { VisitMark } from '../components/map/VisitMark';
import { Empty } from '../components/ui';
import { naverMapLink } from '../map/naverSdk';
import { Link, useLocation } from '../router';

export default function VisitPreview() {
  const { query } = useLocation();
  const item = examples.find(it => it.venue.name === query.get('visit'));
  const fromList = query.get('view') === 'list';
  const back = visitUrl(query, undefined, fromList ? 'list' : 'map');
  const backLabel = fromList ? '체험단 목록으로 돌아가기' : '체험단 지도로 돌아가기';
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => { title.current?.focus({ preventScroll: true }); }, [item]);
  if (!item?.example) return <div className="wrap section">
    <Empty level={1} pose="discover" title="매장을 찾을 수 없어요" action={<Link className="btn" to={back}>{backLabel}</Link>} />
  </div>;
  const { venue, example } = item;
  const cafe = venue.category === 'cafe';
  const subject = cafe ? '음료나 디저트' : '식사 메뉴';
  return <div className="wrap detail visit-preview">
    <nav className="crumbs" aria-label="현재 위치"><Link to={back}>← {backLabel}</Link></nav>
    <div className="detail-grid">
      <div className="detail-main">
        <section className="visit-map" aria-label="매장 위치">
          <NaverExperienceMap items={[item]} selectedId={venue.id} onSelect={() => {}} interactive={false}
            fitKey={venue.id} label={venue.name + ' 위치'} />
          <a className="btn btn-sm" href={naverMapLink(venue)} target="_blank" rel="noopener noreferrer">네이버 지도에서 보기 ↗</a>
        </section>
        <section className="detail-sec">
          <h2 className="h3">체험 안내</h2>
          <p>{venue.region.sigungu}에 있는 {venue.name}에서 {subject}를 체험하고 방문 후기를 작성하는 예시입니다.</p>
          <p>시식, 예약, 할인 등 실제 제공 혜택은 없습니다.</p>
        </section>
        <section className="detail-sec">
          <h2 className="h3">리뷰 미션 예시</h2>
          <ul className="dot-list">
            <li>{cafe ? '음료의 향과 맛, 디저트와 어울리는 조합을 소개해 주세요.' : '주문한 메뉴의 맛과 구성, 함께 먹기 좋은 메뉴를 소개해 주세요.'}</li>
            <li>직접 찍은 사진과 함께 매장 분위기와 찾아가는 길을 기록해 주세요.</li>
            <li>실제 체험 시에는 제공받은 혜택을 글 첫머리에 밝혀 주세요.</li>
          </ul>
        </section>
      </div>
      <aside className="apply-panel card">
        <VisitMark venue={venue} />
        <div className="xprev-meta"><span className="badge">방문형</span><span className="badge">{venueCategoryLabel(venue.category)}</span></div>
        <h1 className="h2" ref={title} tabIndex={-1}>{venue.name} 방문 체험단</h1>
        <p className="notice small"><span><b>테스트용 공고</b> · 실제 매장과 제휴하거나 신청을 받지 않습니다.</span></p>
        <dl className="facts">
          <div><dt>모집 일정</dt><dd>미정</dd></div>
          <div><dt>모집 인원</dt><dd><b>{example.quota}명</b> (예시)</dd></div>
          <div><dt>매장 주소</dt><dd>{venue.address}</dd></div>
          <div><dt>리뷰 채널</dt><dd>블로그 또는 인스타그램</dd></div>
          {example.month && example.reviews && <div><dt>방문자 리뷰</dt><dd>{example.reviews.toLocaleString('ko-KR')}건 · {example.month} 자료</dd></div>}
        </dl>
        {!venue.representativeImage && <p className="small muted">매장명으로 만든 임시 로고입니다.</p>}
        <Link className="btn btn-primary" to={fromList ? '/experiences/?view=map&q=' + encodeURIComponent(venue.name) : back}>{fromList ? '지도에서 매장 보기' : '지도에서 더 찾아보기'}</Link>
      </aside>
    </div>
    <Related key={venue.id} items={{posts:[],campaigns:[]}} places={<RelatedPlaces venue={venue}/>}
      guides={[{title:venue.name+' 방문 전에 확인할 것',mark:<VisitMark venue={venue}/>,
        text:venue.address+'의 영업시간과 휴무일을 지도에서 확인하세요. '+(cafe?'디저트가 나오는 시간과 포장 가능 여부':'주문 마감 시간과 예약 여부')+'도 확인해 두세요. 이 매장은 예시이며 실제 모집은 진행하지 않습니다.'}]}/>
  </div>;
}
