import { FrontCard } from './FrontCard';
import { CampaignPhoto } from '../phase02/CampaignCard';
import { kinds, label, type Campaign } from '../phase02/model';
import { Link } from '../router';
import { DataState } from '../business/model';
import { StateView } from './system';
import { useFrontKind } from './FrontHeader';

type Feed = {data?: Campaign[]; error?: unknown};

export function ServerFront({state, restricted, notice}: {
  state: Feed; restricted: boolean; notice?: string;
}) {
  const kind = useFrontKind();
  const more = '/experiences?state=open' + (kind === 'all' ? '' : '&kind=' + kind);
  return <>
    {restricted ? <StateView title="초대 회원 전용 모집" actions={<Link className="btn" to="/login">로그인</Link>}>
      초대받은 계정으로 로그인하면 모집 중인 체험단을 볼 수 있어요.
    </StateView> : <DataState state={state}>{rows => {
      const visible = rows.filter(c => c.state === 'open' && (kind === 'all' || c.kind === kind)).slice(0, 10);
      if (!visible.length) return <StateView title="지금 모집 중인 체험단이 없어요" actions={
        <Link className="btn btn-sm" to="/experiences?state=scheduled">모집 예정 보기</Link>
      }>다른 유형을 선택하거나 예정된 모집을 확인해 주세요.</StateView>;
      return <ul className="front-grid">
        {visible.map(c => <FrontCard key={c.id} to={'/experiences/' + c.id}
          photo={<CampaignPhoto c={c}/>} title={c.title} kind={kinds[c.kind]}
          benefit={c.details.benefit || c.details.offer} deadline={c.recruit_end}
          channels={c.channels} quota={c.quota} applicants={c.applicants} stamps={c.stamps}
          status={c.application && label(c.application.status)}
        />)}
      </ul>;
    }}</DataState>}
    <div className="front-end">
      {notice && <p role="note">{notice} <Link to="/faq">자세히</Link></p>}
      {!restricted && <Link to={more}>{kind === 'all' ? '전체' : kinds[kind]} 체험단 더 보기 ↗</Link>}
    </div>
  </>;
}
