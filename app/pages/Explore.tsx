import { useEffect, useRef, useState } from 'react';
import type { CategoryId } from '../api/types';
import { REWARDS, campaignStatus, categoryById, brandById } from '../data/catalog';
import { campaignsOf } from '../api/demo';
import { useDemo } from '../api/hooks';
import { Link } from '../router';
import { TreasureMap, atlasOrder } from '../art/TreasureMap';
import { Modal, ProductPhoto, StampIcon, dday, useTitle } from '../components/ui';
import { StampCount } from '../components/Cards';
import { localCampaignMode, label, type Campaign as ServerCampaign } from '../phase02/model';
import { ISLAND_SERVER, islandCounts, islandHref, islandOf } from '../phase02/islands';
import { CampaignPhoto } from '../phase02/CampaignCard';
import { errorText, useBusinessData } from '../business/model';
import { Skeleton, StateView } from '../components/system';

const order = (state: string) => ['open', 'scheduled'].includes(state) ? ['open', 'scheduled'].indexOf(state) : 2;

/** Local build: the island's campaigns from GET /campaigns. Errors show a retry, never demo rows. */
function LocalIslandList({ cat, state, retry }: { cat: Cat; state: { data?: ServerCampaign[]; error?: unknown }; retry: () => void }) {
  if (state.error) return <StateView kind="error" compact level={3} title="체험단을 불러오지 못했어요" actions={<button className="btn btn-sm" onClick={retry}>다시 시도</button>}>{errorText(state.error)}</StateView>;
  if (!state.data) return <Skeleton rows={3} />;
  if (!ISLAND_SERVER[cat].length) return <StateView compact level={3} title="아직 이 섬에 연결된 카테고리가 없어요">개발 서버에는 이 섬에 해당하는 체험단 카테고리가 없어요. 전체 목록에서 찾아보세요.</StateView>;
  const rows = state.data.filter(c => islandOf(c.category) === cat).sort((a, b) => order(a.state) - order(b.state)).slice(0, 6);
  if (!rows.length) return <StateView compact level={3} title="이 섬에는 아직 체험단이 없어요">새 체험단이 열리면 여기에 보여 드려요.</StateView>;
  return (
    <ul className="ep-list">
      {rows.map(c => {
        const st = c.state === 'open' ? 'open' : c.state === 'scheduled' ? 'upcoming' : 'closed';
        return (
          <li key={c.id}><Link to={'/experiences/' + c.id} className={'ep-item is-' + st}>
            <span className="ep-photo"><CampaignPhoto c={c} size={36} /></span>
            <span className="ep-txt"><small>{c.details.brand} · {c.state === 'open' ? dday(c.recruit_end) : label(c.state)}</small><b>{c.title}</b></span>
            <StampCount n={c.stamps} label={false} />
          </Link></li>
        );
      })}
    </ul>
  );
}

type Cat = Exclude<CategoryId, 'etc'>;

export default function Explore() {
  useTitle('보물지도 탐험');
  const [selected, setSelected] = useState<Cat | null>(null);
  const [chest, setChest] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const [rev, setRev] = useState(0);
  const server = useBusinessData<ServerCampaign[]>(localCampaignMode ? '/campaigns?sort=deadline' : '', rev);
  const data = useDemo(s => {
    const list = campaignsOf(s);
    const counts: Partial<Record<CategoryId, number>> = {};
    for (const c of list) if (campaignStatus(c) === 'open') counts[c.category] = (counts[c.category] ?? 0) + 1;
    return { list, counts, stock: s.stock };
  });
  const pick = (cat: Cat) => {
    setSelected(cat);
    requestAnimationFrame(() => {
      panel.current?.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
      if (matchMedia('(max-width: 1000px)').matches) panel.current?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' });
    });
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setSelected(null); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
  const counts = localCampaignMode ? (server.data ? islandCounts(server.data) : {}) : data.counts;
  const meta = selected ? categoryById(selected) : null;
  const camps = selected ? data.list.filter(c => c.category === selected).sort((a, b) => ['open', 'upcoming', 'closed'].indexOf(campaignStatus(a)) - ['open', 'upcoming', 'closed'].indexOf(campaignStatus(b))) : [];

  return (
    <>
      <div className="atlas-spread">
        <TreasureMap counts={counts} selected={selected} onSelect={pick} title="보물지도에서 체험단 카테고리 선택" />
        <div className="atlas-directory">
          <h1>보물지도</h1>
          <ol aria-label="섬별 모집 중인 체험단 수">
            {atlasOrder.map((cat,i)=><li key={cat}>
              <button onClick={()=>pick(cat)} aria-pressed={selected===cat}>
                <span>0{i+1}</span>{categoryById(cat).island}
                {counts[cat] !== undefined && <b aria-label={`모집 중 ${counts[cat]}건`}>{counts[cat]}</b>}
              </button>
            </li>)}
          </ol>
          <div ref={panel} className="atlas-details" aria-live="polite">
            {meta && selected ? (
              <>
                <button className="modal-close" onClick={() => setSelected(null)} aria-label="섬 선택 해제">×</button>
                <h2 className="h2" tabIndex={-1} style={{ outline: 'none' }}>{meta.island}</h2>
                <p className="muted small">{meta.blurb}</p>
                {localCampaignMode ? <LocalIslandList cat={selected} state={server} retry={() => setRev(r => r + 1)} /> : <ul className="ep-list">
                  {camps.map(c => {
                    const st = campaignStatus(c);
                    return (
                      <li key={c.id}><Link to={'/experiences/' + c.slug} className={'ep-item is-' + st}>
                        <span className="ep-photo"><ProductPhoto campaign={c} /></span>
                        <span className="ep-txt"><small>{brandById(c.brandId).name} · {st === 'open' ? dday(c.recruitEnd) : st === 'upcoming' ? '모집 예정' : '모집 마감'}</small><b>{c.title}</b></span>
                        <StampCount n={c.stamps} label={false} />
                      </Link></li>
                    );
                  })}
                </ul>}
                <Link to={islandHref(selected)} className="btn btn-primary btn-block">{meta.island} 체험단 모두 보기</Link>
              </>
            ) : (
              <div>
                <h2 className="h3">어느 섬으로 갈까요?</h2>
                <p className="muted">지도나 목록에서 섬을 선택해 보세요. 숫자는 지금 모집 중인 체험단 수예요.</p>
              </div>
            )}
          </div>
          <div className="atlas-extras">
            <Link to={islandHref('etc')} className="link small">기타 체험단 보기</Link>
            <button onClick={()=>setChest(true)} className="btn btn-sm btn-yellow">보물상자 열기</button>
          </div>
        </div>
      </div>
      {chest && (
        <Modal title="보물상자 속 리워드" onClose={() => setChest(false)}>
          <p className="small muted">상자에서 무작위로 나오지 않아요. 원하는 상품을 직접 골라 스탬프로 교환해요.</p>
          {localCampaignMode ? <p className="small">리워드 목록과 재고는 리뷰어 계정으로 리워드샵에서 확인할 수 있어요.</p> : <ul className="pop-rewards">
            {REWARDS.filter(r => (data.stock[r.id] ?? 0) > 0).slice(0, 4).map(r => (
              <li key={r.id}><Link to={'/rewards/' + r.slug}><img src={r.image} alt="" /><span><small>{brandById(r.brandId).name}</small>{r.name}</span><b className="pop-cost"><StampIcon size={18} /><span className="num">{r.cost}</span></b></Link></li>
            ))}
          </ul>}
          <Link to="/rewards" className="btn btn-yellow btn-block" style={{ marginTop: 14 }}>리워드샵 전체 보기</Link>
        </Modal>
      )}
    </>
  );
}
