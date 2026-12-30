import { AuthNav } from '../auth/navigation';
import { useContext, useState, type ReactNode } from 'react';
import type { CategoryId } from '../api/types';
import { REWARDS, brandById } from '../data/catalog';
import { Link } from '../router';
import { useDemo } from '../api/hooks';
import { TreasureMap } from '../art/TreasureMap';
import { Modal, StampIcon } from './ui';
import { localCampaignMode } from '../phase02/model';
import { FrontTabs } from './FrontHeader';
import { Edition } from './Edition';

function HeroPop({ kind, onClose }: { kind: 'chest' | 'sticker'; onClose: () => void }) {
  const stock = useDemo(s => s.stock);
  // The local build has no public reward catalogue API, so it shows no demo products here.
  const picks = localCampaignMode ? [] : REWARDS.filter(r => (stock[r.id] ?? 0) > 0).slice(0, 3);
  return (
    <Modal className="hero-pop" labelledBy="atlas-info" onClose={onClose}>
      {kind === 'chest' ? <>
        <h2 id="atlas-info" className="h3" tabIndex={-1}>보물상자 속 진짜 선물</h2>
        <p className="small muted">무작위 뽑기가 아니에요. 리워드샵에서 <b>직접 고른 상품</b>을 스탬프로 교환해요.</p>
        {picks.length > 0 && <ul className="pop-rewards">
          {picks.map(r => (
            <li key={r.id}><Link to={'/rewards/' + r.slug}>
              <img src={r.image} alt="" loading="lazy" /><span><small>{brandById(r.brandId).name}</small>{r.name}</span>
              <b className="pop-cost"><StampIcon size={18} /><span className="num">{r.cost}</span></b>
            </Link></li>
          ))}
        </ul>}
        <Link to="/rewards" className="btn btn-sm btn-yellow">리워드샵 둘러보기</Link>
      </> : <>
        <h2 id="atlas-info" className="h3" tabIndex={-1}>경험이 스티커로 남아요</h2>
        {localCampaignMode ? <p>매장과 제품을 체험하고 리뷰를 남겨요.<br/>승인된 리뷰마다 스탬프와 스티커를 모아요.</p>
          : <p>새로운 곳을 체험하고 리뷰를 남겨요.<br/>스탬프와 스티커로 나만의 수집첩을 채워요.</p>}
        <p className="small">리뷰 미션이 승인되면 그 브랜드의 스티커가 스티커북에 붙어요. 스티커는 <b>나만의 수집 기록</b>이라 교환할 때 사라지지 않아요.</p>
        <p className="small muted">상품 교환에는 스티커가 아니라 <b>스탬프</b>를 써요.</p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Link to="/my/stickerbook" className="btn btn-sm btn-primary">스티커북 열기</Link>
          <Link to="/how-it-works" className="btn btn-sm">스티커와 스탬프 차이</Link>
        </div>
      </>}
    </Modal>
  );
}

function Arrow() {
  return <svg width="24" height="24" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path d="M6 22 22 6H6M22 6v16"/>
  </svg>;
}

export function HomeHero({ counts, children }: { children: ReactNode; counts: Partial<Record<CategoryId, number>> }) {
  const auth=useContext(AuthNav);
  const [pop, setPop] = useState<null | 'chest' | 'sticker'>(null);
  return <>
    {__STAMPEE_EDITORIAL__ ? <Edition>{children}</Edition> : <section className="front" aria-labelledby="front-title">
      <div className="front-banner atlas-cover">
        <div className="front-intro" id="hero-title">
          <h1 id="front-title">오늘의 체험단</h1>
          <Link className="atlas-link" to="/explore" title="보물지도 펼치기">탐험지도 보기 <Arrow/></Link>
        </div>
        <TreasureMap counts={counts} onMascot={()=>setPop('sticker')} title="취향으로 찾는 탐험지도" strip/>
      </div>
      <FrontTabs/>
      {children}
    </section>}
    {localCampaignMode && <nav className="atlas-paths" aria-label="체험단 시작하기">
      <Link className="btn btn-primary" to="/experiences?state=open">체험단 찾기 <Arrow/></Link>
      <Link className="btn" to={auth?.role==='business'?'/business/campaigns/new':auth?.role||!auth?.signupEnabled?'/brands':'/signup?role=business'}>브랜드 모집 등록</Link>
    </nav>}
    <nav className="atlas-tools" aria-label="체험과 수집">
      <Link to="/experiences">체험단 둘러보기 <Arrow/></Link>
      <button className="tray-book" onClick={()=>setPop('sticker')}>스티커북 소개 <Arrow/></button>
      <button onClick={()=>setPop('chest')}>보물상자 열기 <Arrow/></button>
    </nav>
    {pop && <HeroPop kind={pop} onClose={()=>setPop(null)}/>}
  </>;
}
