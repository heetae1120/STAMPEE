import type { Campaign } from '../api/types';
import { FrontBanner, useFrontKind } from './FrontHeader';
import { StampTag } from '../art/FrontPage';
import { KIND_LABEL } from '../data/catalog';
import { examples, visitUrl } from '../data/seoul-map';
import { Link } from '../router';
import { VisitMark } from './map/VisitMark';
import { ProductPhoto } from './ui';

// Use the original lifestyle photos across the first row. Packshots stay uncropped.
const covers = ['polo-socks', 'reqm-acone', 'granhand-sachet'];
const captions: Record<string,string> = {
  'polo-socks': '폴로 랄프 로렌 양말 기프트 세트', 'reqm-acone': '리큐엠 무선충전 오브제',
  'granhand-sachet': '그랑핸드 사쉐 세트', 'might-pizza': '은평 마이트피자',
  'reqm-qp1000c': '리큐엠 미니 보조배터리', 'reqm-qp2000c': '리큐엠 대용량 보조배터리',
  'reqm-qpd330': '리큐엠 30W 고속 충전기', 'pulio-minimax': '풀리오 미니맥스 마사지건',
};

export function FrontPage({ campaigns }: { campaigns: Campaign[] }) {
  const kind = useFrontKind();
  const selected = campaigns.filter(c => kind === 'all' || c.kind === kind);
  const ordered = [...covers.flatMap(slug => selected.filter(c => c.slug === slug)), ...selected.filter(c => !covers.includes(c.slug))];
  // The visit tab includes the same clearly labelled preview stores as the map.
  const previews = kind === 'visit' ? examples.slice(0, Math.max(0, 9 - ordered.length)) : [];
  return <section className="front" aria-labelledby="front-title">
    <FrontBanner/>
    <ul className="front-grid">
      {ordered.map((c,i) => <li className="front-item" key={c.id}>
        <Link className="front-card" to={'/experiences/' + c.slug} aria-label={c.title + ' · ' + KIND_LABEL[c.kind]}>
          <div className={'front-photo' + (covers.includes(c.slug) ? ' front-crop' : '')}><ProductPhoto campaign={c} /></div>
          <div className="front-caption"><strong>{captions[c.slug] ?? c.title}</strong><span>{KIND_LABEL[c.kind]} ↗</span></div>
        </Link>
        {i === 0 && <StampTag/>}
      </li>)}
      {previews.map(({venue},i) => <li className="front-item" key={venue.id}>
        <Link className="front-card" to={visitUrl(new URLSearchParams('kind=visit'), venue.name, 'list')}>
          <div className="front-photo"><VisitMark venue={venue}/></div>
          <div className="front-caption"><strong>{venue.name}</strong><span>방문형 예시 ↗</span></div>
        </Link>
        {!ordered.length && i === 0 && <StampTag/>}
      </li>)}
    </ul>
    <div className="front-end">
      <p role="note">데모 버전 · 체험단과 상품은 예시입니다. 신청·적립·교환은 이 브라우저에만 저장되며 실제 제공되지 않습니다. <Link to="/faq">자세히</Link></p>
      <Link to={kind === 'all' ? '/experiences' : '/experiences?kind=' + kind}>{kind === 'all' ? '전체' : KIND_LABEL[kind]} 체험단 더 보기 ↗</Link>
    </div>
  </section>;
}
