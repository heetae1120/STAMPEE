// Internal design-system preview. Only the local development build routes here (app/main.tsx), the public
// GitHub Pages build has no /styleguide shell, and the page asks search engines not to index it.
// Every value below is an example for checking components, not service data.
import { useEffect, useState } from 'react';
import { useTitle, StampIcon, StickerIcon, Empty, ErrorBox } from '../components/ui';
import { Panel, PageHead, Progress, Skeleton, Stat, StateView, Stats, Status, Tabs, type Tone } from '../components/system';
import { Mascot, type Pose } from '../art/Mascot';
import { Sticker, STICKER_ART } from '../art/Sticker';
import { Island } from '../art/Island';
import { TreasureMap } from '../art/TreasureMap';
import { Chest, StampImprint, StampTool, Star, Sparkle } from '../art/Deco';
import { CATEGORIES } from '../data/catalog';

const POSES: Pose[] = ['idle', 'walk', 'discover', 'joy', 'stamp', 'chest', 'flag', 'sleep'];
const COLORS: [string, string][] = [['--cream', '페이지 배경'], ['--ivory', '카드·입력·기본 버튼'], ['--ink', '본문·제목'], ['--ink-2', '보조 글자'], ['--ink-3', '비활성·장식 전용'],
  ['--line', '구분선'], ['--line-strong', '입력 테두리'], ['--grape', '주요 버튼·링크·포커스'], ['--press','교환용 도장'], ['--lime','수집 면'], ['--grape-d', '스탬프 글자'], ['--lav-l', '스탬프 배경'],
  ['--peach', '스티커'], ['--peach-l', '스티커 배경'], ['--butter', '강조 노랑'], ['--mint', '민트'], ['--sky', '하늘'], ['--pink', '분홍'], ['--red', '마스코트·브랜드 도장 전용']];
const TONES: [Tone, string][] = [['ok', '승인·완료'], ['info', '안내·예정'], ['warn', '확인 필요'], ['bad', '반려·오류'], ['grape', '스탬프'], ['sticker', '스티커'], ['neutral', '마감·보관']];
const SIZES = [12, 13, 14, 16, 18, 21];
const SPACE = [4, 8, 12, 16, 24, 32, 48];

function Swatch({ name, use }: { name: string; use: string }) {
  const [hex, setHex] = useState('');
  useEffect(() => setHex(getComputedStyle(document.documentElement).getPropertyValue(name).trim()), [name]);
  return <div><i style={{ background: `var(${name})` }} /><b>{name}</b><span>{hex}</span><small>{use}</small></div>;
}

export default function Styleguide() {
  useTitle('디자인 시스템 (개발용)');
  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots'; meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);
  const [tab, setTab] = useState('/styleguide#a');
  return (
    <div className="wrap section sg">
      <p className="eyebrow">Design System</p>
      <h1 className="h1">STAMPEE 디자인 시스템</h1>
      <p className="lead">개발용 미리보기예요. 값의 기준은 <code>DESIGN.md</code>와 <code>app/styles/base.css</code>, 컴포넌트는 <code>app/components/system.tsx</code>예요. 화면의 숫자는 모두 예시예요.</p>

      <h2 className="h2 sg-h">색 토큰</h2>
      <div className="sg-colors">{COLORS.map(([n, u]) => <Swatch key={n} name={n} use={u} />)}</div>

      <h2 className="h2 sg-h">상태 토큰 세트</h2>
      <p className="muted small">연한 배경 · 테두리 · 진한 글자 세 값을 묶어 쓰고, 색만으로 상태를 알리지 않도록 점과 낱말을 함께 둬요. 글자 대비는 모두 4.5:1 이상이에요.</p>
      <div className="sg-row" style={{ alignItems: 'center' }}>{TONES.map(([t, l]) => <Status key={t} tone={t}>{l}</Status>)}</div>
      <div className="sg-row" style={{ alignItems: 'center', marginTop: 12 }}>
        <span className="badge badge-open">모집 중</span><span className="badge badge-upcoming">모집 예정</span><span className="badge badge-closed">모집 마감</span>
        <span className="badge badge-demo">데모</span><span className="badge badge-warn">확인 필요</span><span className="badge badge-bad">반려</span><span className="badge badge-sticker">스티커</span>
      </div>
      <div className="sg-stack">
        <p className="notice info">안내 알림이에요.</p><p className="notice ok">처리가 끝났어요.</p><p className="notice warn">확인이 필요해요.</p><p className="notice bad">요청을 처리하지 못했어요.</p>
      </div>

      <h2 className="h2 sg-h">글자</h2>
      <div className="card sg-type">
        <p className="h-display">경험을 모으는 가장 즐거운 모험</p>
        <p className="h1">페이지 제목 · Pretendard 750</p>
        <p className="h2">섹션 제목 · Pretendard</p>
        <p className="h3">카드 제목 · Pretendard</p>
        {SIZES.map(s => <p key={s} style={{ fontSize: s }}>{s}px · 리뷰 미션이 승인되면 스탬프가 적립돼요.</p>)}
        <p style={{ fontFamily: 'var(--f-poster)', fontSize: 21 }}>뷰티의 섬 · Gasoek One(표지·제목)</p>
        <p className="num" style={{ fontSize: 21 }}>12 / 24 · Archivo Black(숫자·로고)</p>
      </div>

      <h2 className="h2 sg-h">간격 · 모서리 · 그림자</h2>
      <div className="sg-row">{SPACE.map(s => <figure key={s}><i className="sg-space" style={{ width: s, height: s }} /><figcaption>{s}</figcaption></figure>)}</div>
      <div className="sg-row" style={{ marginTop: 16 }}>
        {[['--r-sm', '10'], ['--r', '16'], ['--r-lg', '22']].map(([v, l]) => <figure key={v}><i className="sg-box" style={{ borderRadius: `var(${v})` }} /><figcaption>{l}</figcaption></figure>)}
        <figure><i className="sg-box" style={{ boxShadow: 'var(--shadow)' }} /><figcaption>shadow</figcaption></figure>
        <figure><i className="sg-box" style={{ boxShadow: 'var(--shadow-up)' }} /><figcaption>shadow-up</figcaption></figure>
      </div>

      <h2 className="h2 sg-h">버튼 · 칩 · 재화</h2>
      <p className="muted small">한 화면에 주요 버튼(btn-primary)은 하나만 둬요.</p>
      <div className="sg-row" style={{ alignItems: 'center' }}>
        <button className="btn btn-primary">보물지도 펼쳐보기</button><button className="btn">체험단 둘러보기</button>
        <button className="btn btn-yellow">교환 신청</button><button className="btn" disabled>모집 마감</button><button className="btn btn-sm">작은 버튼</button>
        <button className="chip" aria-pressed="true">선택된 칩</button><button className="chip">칩</button>
        <span className="stamp-pill"><StampIcon /> 스탬프 = 교환 재화</span><span className="stamp-pill sticker-pill"><StickerIcon /> 스티커 = 수집 기록</span>
      </div>

      <h2 className="h2 sg-h">작업 공간 컴포넌트</h2>
      <div className="sg-stack">
        <PageHead title="페이지 제목" actions={<button className="btn btn-sm">보조 동작</button>}>한 줄 설명이 들어가요.</PageHead>
        <div onClickCapture={e => { const a = (e.target as HTMLElement).closest('a'); if (a) { e.preventDefault(); setTab(a.getAttribute('href')!.replace(/^.*\/STAMPY/, '')); } }}>
          <Tabs label="예시 탭" current={to => to === tab} items={[{ to: '/styleguide#a', label: '전체', count: 12 }, { to: '/styleguide#b', label: '진행 중', count: 3 }, { to: '/styleguide#c', label: '완료' }, { to: '/styleguide#d', label: '보관' }]} />
        </div>
        <Stats label="예시 지표">
          <Stat label="보유 스탬프" value={12} kind="stamp" />
          <Stat label="모은 스티커" value="8 / 24" kind="sticker" />
          <Stat label="완료 체험" value={5} note="예시 값" />
          <Stat label="미션 이행률" value="계산 불가" note="분모가 0이면 숫자를 만들지 않아요" />
        </Stats>
        <Panel title="패널" action={<a className="link small" href="#top">전체 보기</a>}>
          <Progress label="다음 등급까지 완료 활동" value={2} max={3} />
          <div style={{ height: 12 }} />
          <Progress label="뷰티의 섬 스티커" value={3} max={6} kind="sticker" />
        </Panel>
        <Panel title="불러오는 중"><Skeleton rows={3} /></Panel>
        <StateView title="아직 신청한 체험단이 없어요" actions={<button className="btn btn-sm">체험단 찾기</button>}>마음에 드는 체험단을 찾아 신청해 보세요.</StateView>
        <StateView kind="error" compact level={3} title="정보를 불러오지 못했어요" actions={<button className="btn btn-sm">다시 시도</button>}>서버가 보낸 오류 문장이 여기에 나와요. 데모 숫자로 대신하지 않아요.</StateView>
        <StateView kind="denied" compact level={3} title="이 화면을 볼 권한이 없어요">권한은 서버가 확인해요.</StateView>
        <Empty title="공개 데모의 빈 상태" pose="sleep">기존 Empty 컴포넌트예요.</Empty>
        <ErrorBox message="기존 ErrorBox 컴포넌트예요." />
      </div>

      <h2 className="h2 sg-h">STAMPEE 캐릭터</h2>
      <div className="sg-row">{POSES.map(p => <figure key={p}><Mascot pose={p} size={120} /><figcaption>{p}</figcaption></figure>)}</div>

      <h2 className="h2 sg-h">카테고리 섬</h2>
      <div className="sg-row">{CATEGORIES.map(c => <figure key={c.id}><Island cat={c.id} top={c.color} side={c.deep} size={220} /><figcaption>{c.island}</figcaption></figure>)}</div>

      <h2 className="h2 sg-h">스티커</h2>
      <div className="sg-row">{Object.keys(STICKER_ART).map((a, i) => <figure key={a}><Sticker art={a} size={96} tilt={(i % 5) * 3 - 6} /><figcaption>{a}</figcaption></figure>)}</div>
      <div className="sg-row"><figure><Sticker art="cup" size={96} locked /><figcaption>미획득</figcaption></figure></div>

      <h2 className="h2 sg-h">보물상자 · 스탬프</h2>
      <div className="sg-row">
        <figure><Chest size={200} /><figcaption>닫힘</figcaption></figure>
        <figure><Chest size={200} open /><figcaption>열림</figcaption></figure>
        <figure><StampImprint size={110} /><figcaption>스탬프 자국</figcaption></figure>
        <figure><StampTool size={90} /><figcaption>도장</figcaption></figure>
        <figure><Star size={50} /><Sparkle size={40} /><figcaption>장식</figcaption></figure>
      </div>

      <h2 className="h2 sg-h">보물지도</h2>
      <div className="paper" style={{ padding: 16 }}><TreasureMap counts={{ beauty: 3, food: 2, living: 1, home: 2, fashion: 1, tech: 1 }} /></div>
    </div>
  );
}
