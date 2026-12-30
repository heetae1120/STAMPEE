import type { MapProblem } from '../../map/naverSdk';
import { Mascot } from '../../art/Mascot';

const COPY: Record<MapProblem, [string, string]> = {
  'no-key': ['지도 설정이 아직 끝나지 않았어요', '네이버 지도 Key ID가 등록되지 않아 지도를 표시할 수 없어요.'],
  'auth-failed': ['네이버 지도를 연결하지 못했어요', '잠시 후 다시 시도해 주세요.'],
  'load-failed': ['지도를 불러오지 못했어요', '네트워크 상태를 확인한 뒤 새로고침해 주세요.'],
};

/** Shown instead of the map. The venue list next to it keeps working. */
export function MapFallback({ problem }: { problem: MapProblem }) {
  const [title, body] = COPY[problem];
  return (
    <div className="xmap-fallback" role="status">
      <Mascot pose="discover" size={72} />
      <b>{title}</b>
      <p>{body} 매장 목록에서 체험단을 계속 찾아볼 수 있어요.</p>
      {__STAMPEE_EDITORIAL__ && <button type="button" className="btn btn-sm btn-secondary" onClick={()=>location.reload()}>지도 다시 시도</button>}
      {!__HOSTED__ && problem !== 'load-failed' && (
        <details>
          <summary>운영자 안내</summary>
          <p>네이버 클라우드 Maps 앱에서 Web Dynamic Map과 Web 서비스 URL <code>{location.origin}</code>을 확인해 주세요.
            {__STAMPEE_EDITORIAL__ ? <>개발 서버의 <code>NAVER_MAP_CLIENT_ID</code>에 같은 앱의 공개 Client ID를 설정한 뒤 다시 빌드해 주세요.</> :
              <>지도 설정에 같은 앱의 공개 Client ID를 사용해 주세요.</>}
          </p>
        </details>
      )}
    </div>
  );
}
