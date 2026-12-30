import { Masthead } from '../art/FrontPage';
import { Cafe, Grove } from '../art/Atlas';
import { membershipTiers, scoreLimit, mediaNames } from '../data/creator-tiers';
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

export function Standby({ email, catalog = false }: { email: string; catalog?: boolean }) {
  return (
    <main className="standby">
      <header className="standby-head standby-wrap">
        {catalog && <a className="btn" href="/">← 체험단 목록</a>}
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
            <p>스탬피는 동네 브랜드와 체험단을 연결해요.<br />신규 가입과 공개 모집은 준비 중이에요.</p>
            <nav className="standby-entry" aria-label="기존 회원 전용">
              <a href={catalog ? "https://stampy-staging.onrender.com/business/campaigns/new?entry=member#" : "/members/brand"} rel="noreferrer" className="btn btn-yellow">카카오 브랜드 로그인 <span aria-hidden="true">↗</span></a>
              <a href={catalog ? "https://stampy-staging.onrender.com/admin/premier#" : "/members/premier"} rel="noreferrer" className="btn">관리자 프리미어 심사 <span aria-hidden="true">↗</span></a>
            </nav>
            <p className="standby-hint">기존 계정은 전용 시험 서버에서 로그인해요.<br/>브랜드는 관리자 인증 후 카카오로 전환해 주세요.</p>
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
            <p>브랜드를 등록하고 모집 글을 임시저장할 수 있어요. 공고 공개에는 사업자 인증과 검수가 필요해요.</p>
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

      <section id="membership" className="standby-guide standby-wrap" aria-labelledby="guide-title">
        <div>
          <h2 id="guide-title" className="h2">체험단 멤버십</h2>
          <p>매월 1일, 지난달 체험을 마치고 리뷰를 승인받은 건수로 등급을 정해요. 한 건당 1점씩 최대 {scoreLimit}점까지 쌓여요.</p>
          <ol aria-label="월간 참여 점수별 등급">
            {membershipTiers.map(({name,min},i)=>{
              const max=(membershipTiers[i+1]?.min??scoreLimit+1)-1;
              return <li key={name}><b>{name}</b><span>{min}{min!==max?'–'+max:''}점</span></li>;
            })}
          </ol>
        </div>
        <div className="standby-explain">
          <details>
            <summary>미디어 연결</summary>
            <p>{Object.values(mediaNames).join(' · ')} 중 활동하는 채널의 아이디나 프로필 주소를 등록해 두면 신청할 때 바로 선택할 수 있어요.</p>
          </details>
          <details>
            <summary>프리미어 전용 체험단</summary>
            <p>월간 등급과 별도로 채널마다 심사를 받아요. 소개란에 확인 문구를 넣고 운영자 승인을 받으면 해당 채널의 전용 모집에 신청할 수 있어요.</p>
          </details>
        </div>
      </section>

      <footer className="standby-foot">
        <div className="standby-wrap">
          <span>운영 · 키츠노드</span>
          {email && <a href={`mailto:${email}`}>
            <span>서비스·제휴 문의</span>
            <strong>{email}</strong>
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
              <path d="M2 16 16 2H3m13 0v13" stroke="currentColor" strokeWidth="2" />
            </svg>
          </a>}
        </div>
      </footer>
    </main>
  );
}
