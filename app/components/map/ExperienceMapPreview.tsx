import type { MapItem } from '../../api/demo';
import { brandById, campaignStatus, venueCategoryLabel } from '../../data/catalog';
import { naverMapLink } from '../../map/naverSdk';
import { Link, useLocation } from '../../router';
import { visitUrl } from '../../data/seoul-map';
import { VisitMark } from './VisitMark';
import { StampCount } from '../Cards';
import { DemoBadge, ProductPhoto, StatusBadge, dday, fmtDate } from '../ui';

/** Card for one venue: shown for the selected marker and in the venue list. */
export function ExperienceMapPreview({ item, onClose, compact }: { item: MapItem; onClose?: () => void; compact?: boolean }) {
  const { query } = useLocation();
  const { venue: v, campaigns } = item;
  if (item.example) {
    const { reviews, month, quota } = item.example;
    return (
      <article className="xprev xprev-example" aria-label={v.name}>
        {onClose && <button className="xprev-close" onClick={onClose} aria-label="매장 카드 닫기">×</button>}
        <VisitMark venue={v} />
        <div className="xprev-body">
          <p className="xprev-meta">
            <span className="badge">{venueCategoryLabel(v.category)}</span>
            <span className="small">모집 {quota}명 · 테스트</span>
            {item.distanceKm !== undefined && <span className="small">{item.distanceKm.toFixed(1)}km</span>}
          </p>
          <h3 className="xprev-name">{v.name}</h3>
          <p className="small muted xprev-addr">{v.address}</p>
          {reviews && month && <span className="small muted">방문자 리뷰 {reviews.toLocaleString('ko-KR')}건 · {month.replace('-', '.')} 자료</span>}
          <Link className="btn btn-sm visit-details-link" to={visitUrl(query, v.name)}>체험단 상세 보기</Link>
          {!compact && <a className="link small link-solo xmap-search-link" href={naverMapLink(v)} target="_blank" rel="noopener noreferrer">네이버 지도에서 보기 ↗</a>}
        </div>
      </article>
    );
  }
  const first = campaigns[0];
  const address = v.demo ? `${v.region.sido} ${v.region.sigungu} 근처 (실제 위치 아님)` : v.roadAddress;
  const caption = v.buildingPreview ? v.address : `${brandById(v.brandId)?.name} · ${address}`;
  return (
    <article className={'xprev' + (compact ? ' is-compact' : '')} aria-label={v.name}>
      {onClose && <button className="xprev-close" onClick={onClose} aria-label="매장 카드 닫기">×</button>}
      <div className="xprev-photo">
        {v.representativeImage ? <img className={v.buildingPreview ? 'visit-logo' : undefined} src={v.representativeImage} alt="" loading="lazy" /> : <ProductPhoto campaign={first} />}
      </div>
      <div className="xprev-body">
        <p className="xprev-meta">
          <span className="badge">{venueCategoryLabel(v.category)}</span>
          {v.demo ? <DemoBadge text={v.buildingPreview ? '체험용' : '가상 매장'} /> : v.isVerified && <span className="badge badge-open">검증된 매장</span>}
          {item.distanceKm !== undefined && <span className="small muted">{item.distanceKm < 1 ? Math.round(item.distanceKm * 1000) + 'm' : item.distanceKm.toFixed(1) + 'km'}</span>}
        </p>
        <h3 className="xprev-name">{v.name}</h3>
        <p className="small muted xprev-addr">{caption}</p>
        <ul className="xprev-camps">
          {campaigns.map(c => {
            const st = campaignStatus(c);
            return (
              <li key={c.id}>
                <div><StatusBadge status={st} /> <b>{c.title}</b></div>
                <span className="small">{c.benefit}</span>
                <span className="small"><b>{c.quota}명</b> · {fmtDate(c.recruitStart)} – {fmtDate(c.recruitEnd)}{st === 'open' ? ` (${dday(c.recruitEnd)})` : ''}</span>
                <div className="xprev-row"><StampCount n={c.stamps} /><Link className="btn btn-sm" to={'/experiences/' + c.slug}>상세 보기</Link></div>
              </li>
            );
          })}
        </ul>
        {v.buildingPreview && <a className="link small link-solo xmap-search-link" href={naverMapLink(v)} target="_blank" rel="noopener noreferrer">네이버 지도에서 찾기 ↗</a>}
        {!compact && !v.demo && <a className="link small link-solo" href={naverMapLink(v)} target="_blank" rel="noopener noreferrer">네이버 지도에서 보기 ↗</a>}
      </div>
    </article>
  );
}
