import type { ReactNode } from 'react';
import type { Channel } from '../api/types';
import { CHANNEL_LABEL } from '../data/catalog';
import { Link } from '../router';
import { StampShape } from '../art/FrontPage';
import { dday } from './ui';

function ReviewChannel({ channel }: { channel: Channel }) {
  const name = channel === 'blog' ? '네이버 블로그' : CHANNEL_LABEL[channel];
  return <span className={'front-channel is-' + channel} role="img" aria-label={name} title={name}>
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
      {channel === 'blog' ? <path d="M5 5h5l4 6V5h5v14h-5l-4-6v6H5Z" /> :
        channel === 'instagram' ? <g stroke="currentColor" strokeWidth="1.9" fill="none">
          <rect x="4" y="4" width="16" height="16" rx="5"/><circle cx="12" cy="12" r="3.8"/>
          <circle cx="17" cy="7" r="1.1" fill="currentColor" stroke="none"/>
        </g> : <path d="M8 5v14l11-7Z"/>}
    </svg>
  </span>;
}

type CardProps = {
  to: string; photo: ReactNode; cover?: boolean; title: string; kind: string;
  benefit?: string; deadline?: string; channels?: Channel[]; applicants?: number;
  quota?: number; stamps?: number; status?: string;
};

export function FrontCard({ to, photo, cover, title, kind, benefit, deadline, channels,
  applicants, quota, stamps, status }: CardProps) {
  return <li className="front-item">
    <Link className="front-card" to={to}>
      <div className={'front-photo' + (cover ? ' front-crop' : '')}>
        {photo}
        {!!channels?.length && <div className="front-channels">
          {channels.map(ch => <ReviewChannel key={ch} channel={ch}/>)}
        </div>}
      </div>
      <strong className="front-caption">{title}</strong>
      <div className="front-benefit">{benefit}</div>
      <div className="front-facts">
        <b>{deadline ? dday(deadline).replace(/^D-(\d+)$/, '$1일 남음') : '매장 예시'}</b>
        {quota != null && <span>{applicants != null
          ? <>신청 {applicants.toLocaleString('ko-KR')} <span className="front-quota">/ {quota}명</span></>
          : <>모집 {quota}명</>}</span>}
      </div>
      <div className="front-labels">
        <span>{kind}</span>
        {!!stamps && <span><svg viewBox="0 0 64 80" aria-hidden="true"><StampShape/></svg>스탬프 {stamps}개</span>}
        {status && <b>{status}</b>}
      </div>
    </Link>
  </li>;
}
