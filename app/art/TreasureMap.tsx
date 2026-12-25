import type { CategoryId } from '../api/types';
import { categoryById } from '../data/catalog';
import { islandHref } from '../phase02/islands';
import { Link } from '../router';
import { Island } from './Island';
import { Mascot } from './Mascot';

export const atlasOrder = ['food','living','beauty','home','fashion','tech'] as const;
type IslandCat = typeof atlasOrder[number];

function RoutePrint() {
  return <svg className="atlas-sea" viewBox="0 0 900 700" preserveAspectRatio="none" aria-hidden="true" fill="none" stroke="currentColor">
    <path d="M0 175H900M0 350H900M0 525H900M225 0V700M450 0V700M675 0V700" opacity=".12"/>
    {[225,450,675].map(x=>[175,350,525].map(y=><path key={x+'-'+y} d={`M${x-8} ${y}h16m-8-8v16`} strokeWidth="2"/>))}
    <g strokeWidth="4.5" strokeDasharray="10 10">
      <path className="atlas-route" d="M99 595Q260 630 324 553C420 380 52 458 243 224S461 289 585 182S830 27 774 147S292 390 657 490"/>
      <path className="atlas-mobile-route" d="M153 595Q345 635 288 483C234 355 55 386 234 203Q454 36 576 245Q643 325 747 154C860-27 436 100 450 350Q459 516 666 497"/>
    </g>
    {[[402,118],[166,518],[309,593],[705,257],[131,119],[61,378],[514,604],[828,397],[621,105],[361,399]].map(([x,y])=>
      <path key={x} transform={`translate(${x} ${y})`} strokeWidth="4" d={y%2 ? "M-8-8 8 8M-8 8 8-8" : "M-15 1q4-6 8 0t8 0t8 0t8 0"}/>)}
  </svg>;
}

interface MapProps {
  counts?: Partial<Record<CategoryId, number>>;
  selected?: CategoryId | null;
  onSelect?: (cat: IslandCat) => void;
  onMascot?: () => void;
  title?: string;
}

export function TreasureMap({ counts = {}, selected, onSelect, onMascot, title = 'STAMPEE 보물지도' }: MapProps) {
  return <div className={'atlas-map'+(onSelect?' atlas-open':'')} role="group" aria-label={title}>
    <RoutePrint/>
    <svg aria-hidden="true" className="atlas-north" viewBox="0 0 100 108" stroke="currentColor" fill="none" strokeWidth="2">
      <circle cx="50" cy="60" r="35" strokeDasharray="1.3 3.28" strokeWidth="6"/>
      <circle cx="50" cy="60" r="29"/>
      <path d="M7 60H93M50 18V103M45 15V3L55 15V3" strokeWidth="3"/>
      <g transform="rotate(23 50 60)"><path d="M41 60L50 21L59 60L50 99Z" fill="white"/>
        <path d="M41 60L50 21L59 60Z" fill="currentColor"/></g>
    </svg>
    <span className="atlas-key">동네 산책도</span>
    {atlasOrder.map((cat, i) => {
      const name=categoryById(cat).island;
      const count=counts[cat];
      const label=name+(count===undefined?'':' · 모집 중 '+count+'건');
      const style='atlas-stop atlas-'+cat;
      const content=<>
        {(i<2||onSelect)&&<Island cat={cat}/>}
        <span className="atlas-label"><b>0{i+1}</b>{name}</span>
      </>;
      return onSelect
        ? <button key={cat} className={style} aria-pressed={selected===cat} onClick={()=>onSelect(cat)} aria-label={label}>{content}</button>
        : <Link key={cat} className={style} to={islandHref(cat)} aria-label={label}>{content}</Link>;
    })}
    {onMascot ? <button className="atlas-guide" type="button" onClick={onMascot} aria-label="스탬피의 스티커북 소개 보기"><Mascot pose="flag"/></button>
      : <span className="atlas-guide"><Mascot pose="flag"/></span>}
  </div>;
}
