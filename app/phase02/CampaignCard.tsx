// Server campaign card (local build). Uses the public postcard styles (xcard) so the demo site and the
// development server read as one product. Every value comes from GET /campaigns; nothing is invented.
import type { ReactNode } from 'react';
import { Link } from '../router';
import { Sticker } from '../art/Sticker';
import { CATEGORIES, STICKERS } from '../data/catalog';
import { StampIcon, dday, fmtDate } from '../components/ui';
import { categories, channels, kinds, label, type Campaign } from './model';
import { islandOf } from './islands';

const badge = (state: string) => state === 'open' ? 'badge-open' : state === 'scheduled' ? 'badge-upcoming' : 'badge-closed';

/** Product photo, or the island-colored sticker placeholder when the campaign has no image yet. */
export function CampaignPhoto({ c, alt = '', size = 72 }: { c: Campaign; alt?: string; size?: number }) {
  const island = CATEGORIES.find(x => x.id === islandOf(c.category))!;
  const sticker = STICKERS.find(s => s.id === c.sticker_id);
  return c.details.image
    ? <img className="photo" src={c.details.image} alt={alt} loading="lazy" decoding="async" referrerPolicy="no-referrer" />
    : <div className="photo photo-ph" style={{ background: island.color }} role="img" aria-label="제품 사진 준비 중">
        {sticker && <Sticker art={sticker.art} size={size} />}<span>사진 준비 중</span>
      </div>;
}

export function ServerCampaignCard({ c, action, headingLevel = 3 }: { c: Campaign; action?: ReactNode; headingLevel?: 2 | 3 }) {
  const island = CATEGORIES.find(x => x.id === islandOf(c.category))!;
  const sticker = STICKERS.find(s => s.id === c.sticker_id);
  const H = (`h${headingLevel}`) as 'h3';
  const status = c.state === 'open' ? 'open' : c.state === 'scheduled' ? 'upcoming' : 'closed';
  return (
    <article className={'xcard is-' + status}>
      <div className="xcard-photo">
        <CampaignPhoto c={c} />
        <span className="cat-tag" style={{ background: island.color }}>{sticker && <Sticker art={sticker.art} size={26} />}{categories[c.category] ?? c.category}</span>
        {c.state === 'open' && <span className="postmark"><span className="num">{dday(c.recruit_end)}</span></span>}
      </div>
      <div className="xcard-body">
        <div className="xcard-meta"><span className={'badge ' + badge(c.state)}>{label(c.state)}</span><span className="badge">{kinds[c.kind]}</span>
          {c.details.premierChannel && <span className="badge badge-grape">프리미어 전용</span>}
          {c.application && <span className="badge badge-grape">{label(c.application.status)}</span>}</div>
        {status==='open'&&(c.endingSoon||c.newlyListed)&&<p className="p2-window">{c.endingSoon?'마감 임박 · 72시간 이내':'신규 등록 · 최근 7일'}</p>}
        <p className="xcard-brand">{c.details.brand}{c.details.region ? ' · ' + c.details.region : ''}</p>
        <H className="xcard-title"><Link to={'/experiences/' + c.id} className="stretched">{c.title}</Link></H>
        {(c.details.benefit||c.details.offer) && <p className="xcard-benefit"><b>제공</b> {c.details.benefit||c.details.offer}</p>}
        <dl className="xcard-facts">
          <div><dt>모집</dt><dd>{fmtDate(c.recruit_start)} – {fmtDate(c.recruit_end)}</dd></div>
          <div><dt>채널</dt><dd>{c.details.premierChannel?channels[c.details.premierChannel]:c.channels.map(ch => channels[ch]).join(' · ')}</dd></div>
          <div><dt>인원</dt><dd>{c.quota}명{c.applicants !== undefined ? ` · 신청 ${c.applicants}` : ''}{c.distanceKm != null ? ` · ${c.distanceKm.toFixed(1)}km` : ''}</dd></div>
        </dl>
        <div className="xcard-foot">
          <span className="stamp-count" aria-label={`스탬프 ${c.stamps}개`}><StampIcon size={20} /><b className="num">{c.stamps}</b><span>스탬프</span></span>
          {action ?? <span className="xcard-more" aria-hidden="true">상세 보기 →</span>}
        </div>
      </div>
    </article>
  );
}
