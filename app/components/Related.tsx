import { useState, type ReactNode } from 'react';
import { CHANNEL_LABEL } from '../data/catalog';
import type { Suggestions } from '../data/related';
import { Link } from '../router';
import { Modal } from './ui';

export type Guide = {title:string; text:string; image?:string; mark?:ReactNode};

function Media({src,mark}:{src?:string;mark?:ReactNode}) {
  return <span className="rel-media">{src
    ? <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer"/>
    : mark ?? <span>사진 준비 중</span>}</span>;
}

export function Related({items,guides=[],places}:{
  items:Suggestions; guides?:Guide[]; places?:ReactNode;
}) {
  const [guide,setGuide] = useState<Guide>();
  const {posts,campaigns} = items;
  return <div className="related">
    <section aria-label="연관 콘텐츠">
      <header><h2>연관 콘텐츠</h2>{posts.length>0 && <span>최신순</span>}</header>
      {posts.length ? <ul className="rel-posts">
        {posts.map(p=><li key={p.url}>
          <a href={p.url} target="_blank" rel="noopener noreferrer ugc">
            <Media src={p.image}/>
            <strong>{p.title} 후기 ↗</strong>
            <small>{CHANNEL_LABEL[p.channel as keyof typeof CHANNEL_LABEL]} · {new Date(p.submitted).toLocaleDateString('ko-KR',{timeZone:'Asia/Seoul'})}</small>
          </a>
        </li>)}
      </ul> : guides.length ? <ul className="rel-posts">
        {guides.map(g=><li key={g.title}><button type="button" onClick={()=>setGuide(g)}>
          <Media src={g.image} mark={g.mark}/><strong>{g.title}</strong><small>스탬피 체험 가이드</small>
        </button></li>)}
      </ul> : <p>아직 공개된 후기가 없어요.</p>}
    </section>
    <section aria-label="연관 캠페인">
      <header><h2>연관 캠페인</h2><Link to="/experiences">전체 보기 ↗</Link></header>
      {campaigns.length || places ? <ul className="rel-campaigns">
        {campaigns.map(c=><li key={c.id}><Link to={'/experiences/'+c.id}>
          <Media src={c.image}/><strong>{c.title}</strong><small>{c.info}</small><em>{c.reason}</em>
        </Link></li>)}
        {places}
      </ul> : <p>현재 연결된 다른 캠페인이 없어요.</p>}
    </section>
    {guide && <Modal title={guide.title} onClose={()=>setGuide(undefined)}>
      <p className="small muted">스탬피 체험 가이드</p>
      <p>{guide.text}</p>
    </Modal>}
  </div>;
}
