import { useState } from 'react';
import { Link, navigate } from '../router';
import { StateView, Tabs } from '../components/system';
import { DataState, useBusinessData } from '../business/model';
import { ServerCampaignCard } from '../phase02/CampaignCard';
import { channels, type Campaign } from '../phase02/model';
import { BookmarkButton } from './Discovery';

const filters = ['all', 'blog', 'instagram', 'youtube'] as const;
type Filter = typeof filters[number];
function filterUrl(channel: Filter, deadline: boolean) {
  return '/experiences?view=premier' + (channel === 'all' ? '' : '&premier=' + channel) +
    (deadline ? '&sort=deadline' : '');
}

// A cut-paper medal and the three media formats, drawn in the atlas palette.
function PremierSeal() {
  return <svg className="premier-seal" viewBox="0 0 480 256" aria-hidden="true" focusable="false">
    <g fill="none" stroke="var(--lav)" strokeWidth="1.5">
      <path d="M-80 98Q150 -64 345 82T550 91M-80 112Q150 -50 345 96T550 105M-80 126Q150 -36 345 110T550 119"/>
      <path d="M-80 118Q150 202 294 138T550 148M-80 132Q150 216 294 152T550 162M-80 146Q150 230 294 166T550 176"/>
    </g>
    <g stroke="var(--ink)" strokeWidth="3.5" strokeLinejoin="round">
      <g transform="translate(240 111) rotate(-13)">
        <path fill="var(--butter)" d="M-48 34L-76 118L-42 106L-21 135L1 62L31 132L50 99L84 108L46 31Z"/>
        <path fill="none" d="M-39 43L-58 101M-12 53L-32 113M14 56L34 108M37 44L62 93"/>
        <circle cx="5" cy="6" r="85" fill="var(--ink)"/>
        <circle r="85" fill="var(--pink)"/>
        <circle r="75" strokeWidth="9" strokeDasharray="2 11.09" fill="none"/>
        <circle r="64" fill="var(--ivory)"/>
        <g fillRule="evenodd">
          <path fill="var(--ink)" d="M-33 -37H9C59 -37 58 21 9 21H-4V45H-33ZM-4 -16V0H8C20 0 20 -16 8 -16Z"/>
          <path fill="var(--grape)" d="M-33 -42H9C59 -42 58 16 9 16H-4V40H-33ZM-4 -21V-5H8C20 -5 20 -21 8 -21Z"/>
        </g>
      </g>
      <g className="premier-format" transform="translate(78 75) rotate(14)">
        <path fill="var(--ink)" d="M-27 -22H22L36 -8V37H-27Z"/>
        <path fill="var(--ivory)" d="M-31 -27H17L31 -13V32H-31Z"/>
        <path fill="var(--butter)" d="M17 -27V-13H31Z"/>
        <path d="M-20 -11H6M-20 0H19M-20 11H12" fill="none"/>
      </g>
      <g className="premier-format" transform="translate(112 195) rotate(-15)">
        <rect x="-30" y="-23" width="71" height="49" rx="9" fill="var(--ink)"/>
        <rect x="-35" y="-28" width="71" height="49" rx="9" fill="var(--butter)"/>
        <path fill="var(--ink)" d="M-7 -16L13 -4L-7 8Z"/>
      </g>
      <g className="premier-format" transform="translate(391 98) rotate(14)">
        <path fill="var(--ink)" d="M-32 -19H-13L-7 -31H16L22 -19H42V34H-32Z"/>
        <path fill="var(--ivory)" d="M-37 -24H-18L-12 -36H11L17 -24H37V29H-37Z"/>
        <circle r="18" cy="3" fill="var(--pink)"/>
        <circle r="9" cy="3" fill="var(--ink)"/>
        <path d="M20 -14H29"/>
      </g>
    </g>
  </svg>;
}

type Props = {query: URLSearchParams; bookmarks?: Set<string>; refresh?: () => void};
export default function PremierExplore({query, bookmarks, refresh}: Props) {
  const active = filters.find(key => key === query.get('premier')) ?? 'all';
  const deadline = query.get('sort') === 'deadline';
  const [retry, setRetry] = useState(0);
  const state = useBusinessData<Campaign[]>('/campaigns?premier=' + active +
    (deadline ? '&sort=deadline' : ''), retry);
  const items = filters.map(key => ({
    to: filterUrl(key, deadline), label: key === 'all' ? '전체' : channels[key]
  }));
  return <div className="premier-explore">
    <header className="premier-cover">
      <div className="premier-heading">
        <p className="eyebrow">STAMPEE PREMIER</p>
        <h1 className="h1">프리미어 체험단</h1>
      </div>
      <div className="premier-art"><PremierSeal/></div>
      <div className="premier-guide">
        <p>일반 멤버십과 별개로 운영자가 채널별로 심사해요. <br/>
          승인된 채널로 전용 체험단에 신청할 수 있어요.</p>
        <div className="premier-actions">
          <Link to="/my/membership" className="btn btn-sm btn-primary">프리미어 심사 신청</Link>
          <Link to="/my/media" className="link link-solo">미디어 연결</Link>
        </div>
      </div>
    </header>
    <section className="premier-list" aria-label="프리미어 모집 목록">
      <Tabs label="프리미어 채널" items={items} current={to => to === filterUrl(active, deadline)}/>
      <div className="premier-list-head">
        <h2 className="h3" aria-live="polite">{active === 'all' ? '전체' : channels[active]} 프리미어
          {state.data && <> <span className="num">{state.data.length}</span>건</>}</h2>
        <select className="select" aria-label="정렬 순서" value={deadline ? 'deadline' : 'latest'}
          onChange={e => navigate(filterUrl(active, e.target.value === 'deadline'), {keepScroll:true})}>
          <option value="latest">최신 등록순</option>
          <option value="deadline">마감 임박순</option>
        </select>
      </div>
      <DataState state={state} retry={() => setRetry(i => i + 1)}>{rows => rows.length
        ? <ul className="xgrid p2-results">{rows.map(c => <li key={c.id}>
            <ServerCampaignCard c={c} action={bookmarks && refresh &&
              <BookmarkButton id={c.id} saved={bookmarks.has(c.id)} reload={refresh}/>}/>
          </li>)}</ul>
        : <StateView level={3} title={active === 'all' ? '아직 프리미어 모집이 없어요'
            : channels[active] + ' 모집이 아직 없어요'}
            actions={active === 'all' ? <Link className="btn btn-sm" to="/experiences">전체 체험단 보기</Link>
              : <Link className="btn btn-sm" to={filterUrl('all', deadline)}>다른 채널도 보기</Link>}/>
      }</DataState>
    </section>
  </div>;
}
