import type { Campaign } from '../api/types';
import { StampTag } from '../art/FrontPage';
import { KIND_LABEL } from '../data/catalog';
import { Link } from '../router';
import { FrontBanner, useFrontKind } from './FrontHeader';
import { ProductPhoto } from './ui';
import { StateView } from './system';

// The standalone design build only uses its bundled example catalogue.
export function FrontPage({ campaigns }: { campaigns: Campaign[] }) {
  const kind = useFrontKind();
  const selected = campaigns.filter(c => kind === 'all' || c.kind === kind).slice(0, 9);
  return <section className="front" aria-labelledby="front-title">
    <FrontBanner/>
    {!selected.length ? <StateView title="지금 모집 중인 체험단이 없어요"/> : <ul className="front-grid">
      {selected.map((c,i) => <li className="front-item" key={c.id}>
        <Link className="front-card" to={'/experiences/' + c.slug}>
          <div className="front-photo"><ProductPhoto campaign={c}/></div>
          <div className="front-caption"><strong>{c.title}</strong><span>{KIND_LABEL[c.kind]} ↗</span></div>
        </Link>
        {i === 0 && <StampTag/>}
      </li>)}
    </ul>}
    <div className="front-end">
      <p role="note">데모 버전 · 신청·적립·교환은 이 브라우저에만 저장됩니다. <Link to="/faq">자세히</Link></p>
      <Link to="/experiences">전체 체험단 더 보기 ↗</Link>
    </div>
  </section>;
}
