import { Masthead } from '../art/FrontPage';
import { Cafe, Grove } from '../art/Atlas';
import { Mascot } from '../art/Mascot';

function Neighborhood() {
  return (
    <svg className="standby-map" viewBox="0 0 720 488" aria-hidden="true">
      <g fill="none" stroke="currentColor">
        <g className="standby-chart">
          <path d="M0 118H720M0 244H720M0 370H720M108 0V488M276 0V488M444 0V488M612 0V488" />
          {[108, 276, 444, 612].map(x => (
            <path key={x} transform={`translate(${x} 0)`} strokeWidth="3"
              d="M-8 118H8M0 110V126M-8 244H8M0 236V252M-8 370H8M0 362V378" />
          ))}
        </g>
        <g transform="translate(100 78)" strokeWidth="2.4">
          <path d="M-6-43v-14L6-43v-14M-46 0H46M0-38V44" />
          <circle r="31" />
          <path d="M-10 24 0-37 10 24 0 12Z" fill="currentColor" transform="rotate(26)" />
        </g>
        <path strokeWidth="4" strokeDasharray="5 13" strokeLinecap="round"
          d="M128 285C98 135 316 150 306 80S181 49 229 101C287 164 441 48 523 107
             M625 170C775 337 451 261 482 381C506 476 667 428 617 376C577 335 458 464 338 369" />
        <path strokeWidth="4" d="M32 178l9-9 9 9 9-9 9 9M347 61l8-8 8 8 8-8 8 8M654 336l8-8 8 8 8-8 8 8M433 445l9-9 9 9 9-9 9 9" />
      </g>
      <g transform="translate(384 0)"><svg width="330" height="264" viewBox="0 0 400 320"><Grove/></svg></g>
      <g transform="translate(0 124)"><svg width="446" height="356.8" viewBox="0 0 400 320"><Cafe/></svg></g>
      <g transform="translate(287 237) rotate(7 66 80)"><Mascot pose="flag" size={132} /></g>
      <path className="standby-mark" d="M514 293l45 44m-42 1 41-49" fill="none" strokeWidth="12" />
    </svg>
  );
}

export function Standby({ email }: { email: string }) {
  return (
    <main className="standby">
      <header className="standby-head standby-wrap">
        <div className="standby-name" role="img" aria-label="STAMPEE"><Masthead/></div>
        <span className="standby-status">
          <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 0v24M0 12h24M3.5 3.5l17 17m0-17-17 17" stroke="currentColor" strokeWidth="3.5" />
          </svg>
          오픈 준비 중
        </span>
      </header>

      <section className="standby-cover" aria-labelledby="standby-title">
        <div className="standby-wrap">
          <div className="standby-copy">
            <h1 id="standby-title">취향을 따라<br />동네 한 바퀴<span>.</span></h1>
            <p>스탬피는 동네 브랜드와 체험단을 연결해요.<br />회원가입과 체험단 모집은 아직 열리지 않았어요.</p>
          </div>
          <Neighborhood />
        </div>
      </section>

      <div className="standby-roles standby-wrap">
        <section>
          <svg viewBox="0 0 80 80" aria-hidden="true">
            <g stroke="currentColor" strokeWidth="4" strokeLinejoin="round">
              <path fill="var(--pink)" d="M10 32h60v35H10z" />
              <path fill="var(--cream)" d="M20 67V45h15v22m10-22h15v11H45z" />
              <path fill="var(--butter)" d="M5 29l10-17h50l10 17v2a7 7 0 0 1-14 0 7 7 0 0 1-14 0 7 7 0 0 1-14 0 7 7 0 0 1-14 0 7 7 0 0 1-14 0z" />
              <path d="M19 32l6-19m8 19 2-19m12 19-2-19m16 19-6-19" />
            </g>
          </svg>
          <div>
            <h2 className="h2">브랜드</h2>
            <p>사업자 인증 후 모집 글을 작성해요. 검수를 거쳐 공고를 공개하고 신청자 중에서 체험단을 선정해요.</p>
          </div>
        </section>
        <section>
          <svg viewBox="0 0 80 80" aria-hidden="true">
            <g stroke="currentColor" strokeWidth="4" strokeLinejoin="round">
              <path fill="var(--lime)" d="M9 11h62v45H39L21 71V56H9z" />
              <path fill="none" d="M21 25h38M21 35h38M21 45h23" />
            </g>
          </svg>
          <div>
            <h2 className="h2">체험단</h2>
            <p>마음에 드는 매장이나 제품을 찾아 신청해요. 선정되면 직접 체험하고 솔직한 리뷰를 남겨요.</p>
          </div>
        </section>
      </div>

      <footer className="standby-foot">
        <div className="standby-wrap">
          <span>운영 · 키츠노드</span>
          <a href={`mailto:${email}`}>
            <span>서비스·제휴 문의</span>
            <strong>{email}</strong>
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
              <path d="M2 16 16 2H3m13 0v13" stroke="currentColor" strokeWidth="2" />
            </svg>
          </a>
        </div>
      </footer>
    </main>
  );
}
