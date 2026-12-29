import type { Campaign } from '../api/types';
import { FrontCard } from './FrontCard';
import { useDemo } from '../api/hooks';
import { KIND_LABEL } from '../data/catalog';
import { Link } from '../router';
import { useFrontKind } from './FrontHeader';
import { ProductPhoto } from './ui';
import { StateView } from './system';

// The standalone design build only uses its bundled example catalogue.
export function FrontPage({ campaigns }: { campaigns: Campaign[] }) {
  const kind = useFrontKind();
  const applications = useDemo(s => s.applications);
  const selected = campaigns.filter(c => kind === 'all' || c.kind === kind).slice(0, 9);
  return <>
    {!selected.length ? <StateView title="지금 모집 중인 체험단이 없어요"/> : <ul className="front-grid">
      {selected.map(c => <FrontCard key={c.id} to={'/experiences/' + c.slug}
        photo={<ProductPhoto campaign={c}/>}
        title={c.title} kind={KIND_LABEL[c.kind]} benefit={c.benefit}
        deadline={c.recruitEnd} channels={c.channels} quota={c.quota} stamps={c.stamps}
        applicants={applications.filter(a => a.campaignId === c.id && a.status !== 'cancelled').length}
      />)}
    </ul>}
    <div className="front-end">
      <p role="note">데모 버전 · 신청·적립·교환은 이 브라우저에만 저장됩니다. <Link to="/faq">자세히</Link></p>
      <Link to="/experiences">전체 체험단 더 보기 ↗</Link>
    </div>
  </>;
}
