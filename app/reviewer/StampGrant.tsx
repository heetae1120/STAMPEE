import { useEffect, useRef, useState } from 'react';
import { Link } from '../router';
import { StampImprint, StampTool } from '../art/Deco';
import { Sticker } from '../art/Sticker';
import { STICKERS } from '../data/catalog';
import { reducedMotion } from '../components/ui';
import type { Earned, Ledger } from '../phase02/model';

// Stamp-press feedback for review approvals (Phase 08, local build).
// Rules: plays only for ledger rows the server wrote ('리뷰 미션 승인') after the last time this browser saw the
// account's ledger; the marker is written as soon as the feedback appears, so a refresh never replays it;
// "닫기" skips it; under reduced motion everything shows at once without movement. Nothing is granted here.
const GRANT = '리뷰 미션 승인';
const storageKey = (account: string) => 'stampy.local.grantSeen.' + account;

function readMarker(account: string): string | null {
  try { return (__HOSTED__?sessionStorage:localStorage).getItem(storageKey(account)); } catch { return null; }
}
function writeMarker(account: string, value: string) {
  try { (__HOSTED__?sessionStorage:localStorage).setItem(storageKey(account), value); } catch { /* private mode: feedback may show again, grants are unaffected */ }
}
const latest = (dates: string[]) => dates.reduce((a, b) => (b > a ? b : a), '');

export function StampGrant({ account, ledger, stickers, balance }: { account: string; ledger: Ledger[]; stickers: Earned[]; balance: number }) {
  // Decide once per mount, from the marker as it was before this visit.
  const [fresh] = useState(() => {
    const marker = readMarker(account);
    // First visit in this browser: everything so far counts as seen, so old history is never celebrated.
    if (marker === null) return null;
    const earned = ledger.filter(r => r.amount > 0 && r.reason.startsWith(GRANT) && r.created_at > marker);
    if (!earned.length) return null;
    return { earned, stickers: stickers.filter(s => s.awarded_at > marker).map(s => s.sticker_id) };
  });
  useEffect(() => {
    const seen = latest([...ledger.map(r => r.created_at), ...stickers.map(s => s.awarded_at)]);
    const marker = readMarker(account);
    if (marker === null || seen > marker) writeMarker(account, seen || new Date(0).toISOString());
  }, [account, ledger, stickers]);
  const [open, setOpen] = useState(true);
  if (!fresh || !open) return null;
  return <GrantFeedback earned={fresh.earned} stickers={fresh.stickers} balance={balance} onClose={() => setOpen(false)} />;
}

function GrantFeedback({ earned, stickers, balance, onClose }: { earned: Ledger[]; stickers: string[]; balance: number; onClose: () => void }) {
  const still = reducedMotion();
  const [step, setStep] = useState(still ? 4 : 0);
  const sum = earned.reduce((a, e) => a + e.amount, 0);
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (step >= 4) return;
    const t = setTimeout(() => setStep(s => s + 1), [700, 600, 450, 600][step]);
    return () => clearTimeout(t);
  }, [step]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  const defs = stickers.map(id => STICKERS.find(s => s.id === id)).filter(Boolean) as typeof STICKERS;
  return (
    <section className="approval card rv-grant" aria-labelledby="rv-grant-title">
      <div className="approval-stamp" aria-hidden="true">
        <span className={'ap-tool' + (step >= 1 && !still ? ' is-press' : '')} hidden={still}><StampTool size={56} /></span>
        <span className={'ap-mark' + (step >= 1 ? ' is-on' : '')}><StampImprint size={86} /></span>
      </div>
      <div className="approval-text" role="status">
        <p className="ap-line is-on" id="rv-grant-title"><b>리뷰 미션이 승인됐어요</b></p>
        <p className={'ap-line' + (step >= 2 ? ' is-on' : '')}><span className="ap-plus num">+{sum}</span> 스탬프가 적립됐어요 · 지금 <b className="num">{balance}</b>개</p>
        {defs.length > 0 && <p className={'ap-line' + (step >= 3 ? ' is-on' : '')}>
          <span className="ap-stickers">{defs.map(d => <Sticker key={d.id} art={d.art} size={34} />)}</span>
          스티커 {defs.length}장이 스티커북에 붙었어요 · <Link to="/my/stickerbook" className="link">보러 가기</Link></p>}
        <p className={'ap-line' + (step >= 3 ? ' is-on' : '')}><Link to="/my/stamps" className="link">적립 내역 보기</Link></p>
      </div>
      <button ref={close} type="button" className="btn btn-sm rv-grant-close" onClick={onClose}>닫기</button>
    </section>
  );
}
