import type { Venue } from '../../api/types';
import { examples, visitUrl } from '../../data/seoul-map';
import { venueCategoryLabel } from '../../data/catalog';
import { Link } from '../../router';
import { VisitMark } from './VisitMark';

export function RelatedPlaces({venue}: {venue:Venue}) {
  const nearby = examples.filter(x=>x.venue.id!==venue.id && x.venue.category===venue.category)
    .sort((a,b)=>Number(b.venue.region.sigungu===venue.region.sigungu)-Number(a.venue.region.sigungu===venue.region.sigungu));
  return <>{nearby.slice(0,6).map(({venue:v})=><li key={v.id}>
    <Link to={visitUrl(new URLSearchParams('kind=visit'),v.name,'list')}>
      <span className="rel-media"><VisitMark venue={v}/></span>
      <strong>{v.name}</strong><small>{v.region.sigungu} · {venueCategoryLabel(v.category)}</small><em>방문형 예시</em>
    </Link>
  </li>)}</>;
}
