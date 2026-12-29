import type { Campaign } from '../api/types';
import { useFrontKind } from './FrontHeader';
import { FrontCard } from './FrontCard';
import { useDemo } from '../api/hooks';
import { KIND_LABEL } from '../data/catalog';
import { examples, visitUrl } from '../data/seoul-map';
import { Link } from '../router';
import { VisitMark } from './map/VisitMark';
import { ProductPhoto } from './ui';

// Use the original lifestyle photos for the featured products. Packshots stay uncropped.
const covers = ['polo-socks', 'reqm-acone', 'granhand-sachet'];
const captions: Record<string,string> = {
  'polo-socks': '폴로 랄프 로렌 양말 기프트 세트', 'reqm-acone': '리큐엠 무선충전 오브제',
  'granhand-sachet': '그랑핸드 사쉐 세트', 'might-pizza': '은평 마이트피자',
  'reqm-qp1000c': '리큐엠 미니 보조배터리', 'reqm-qp2000c': '리큐엠 대용량 보조배터리',
  'reqm-qpd330': '리큐엠 30W 고속 충전기', 'pulio-minimax': '풀리오 미니맥스 마사지건',
};

export function FrontPage({ campaigns }: { campaigns: Campaign[] }) {
  const kind = useFrontKind();
  const applications = useDemo(s => s.applications);
  const selected = campaigns.filter(c => kind === 'all' || c.kind === kind);
  const ordered = [...covers.flatMap(slug => selected.filter(c => c.slug === slug)), ...selected.filter(c => !covers.includes(c.slug))];
  // The visit tab includes the same clearly labelled preview stores as the map.
  const previews = kind === 'visit' ? examples.slice(0, Math.max(0, 9 - ordered.length)) : [];
  return <>
    <ul className="front-grid">
      {ordered.map(c => <FrontCard key={c.id} to={'/experiences/' + c.slug}
        photo={<ProductPhoto campaign={c}/>} cover={covers.includes(c.slug)}
        title={captions[c.slug] ?? c.title} kind={KIND_LABEL[c.kind]} benefit={c.benefit}
        deadline={c.recruitEnd} channels={c.channels} quota={c.quota} stamps={c.stamps}
        applicants={applications.filter(a => a.campaignId === c.id && a.status !== 'cancelled').length}
      />)}
      {previews.map(({venue, example}) => <FrontCard key={venue.id}
        to={visitUrl(new URLSearchParams('kind=visit'), venue.name, 'list')}
        photo={<VisitMark venue={venue}/>} title={venue.name} kind="방문형"
        benefit={venue.region.sido + ' ' + venue.region.sigungu} quota={example?.quota}
      />)}
    </ul>
    <div className="front-end">
      <p role="note">데모 버전 · 체험단과 상품은 예시입니다. 신청·적립·교환은 이 브라우저에만 저장되며 실제 제공되지 않습니다. <Link to="/faq">자세히</Link></p>
      <Link to={kind === 'all' ? '/experiences' : '/experiences?kind=' + kind}>{kind === 'all' ? '전체' : KIND_LABEL[kind]} 체험단 더 보기 ↗</Link>
    </div>
  </>;
}
