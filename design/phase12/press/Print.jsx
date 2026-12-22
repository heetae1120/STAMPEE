import proof from '../../../app/art/atlas-ink.webp';
import {Mascot} from '../../../app/art/Mascot';

export function Defs(){
  return <svg aria-hidden="true" width="0" height="0" style={{position:'absolute'}}>
    <defs>
      <filter id="pressure" colorInterpolationFilters="sRGB">
        <feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  -2 -2 -2 0 1.08"/>
      </filter>
      <pattern id="mat" patternUnits="userSpaceOnUse" width="105" height="97">
        <image href={proof} width="105" height="97" preserveAspectRatio="none" filter="url(#pressure)"/>
      </pattern>
      <mask id="inking" maskUnits="userSpaceOnUse" width="200" height="165">
        <rect width="200" height="165" fill="url(#mat)"/>
      </mask>
      <filter id="bleed" x="-8%" y="-10%" width="116%" height="120%">
        <feTurbulence type="fractalNoise" baseFrequency=".24" numOctaves="3" seed="51" result="fiber"/>
        <feDisplacementMap in="SourceGraphic" in2="fiber" scale="3.7" xChannelSelector="R" yChannelSelector="G"/>
      </filter>
      <filter id="line">
        <feTurbulence baseFrequency=".05" numOctaves="2" seed="23" result="w"/>
        <feDisplacementMap in="SourceGraphic" in2="w" scale="3"/>
      </filter>
      <pattern id="shading" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(27)">
        <path d="M0 0V6" stroke="#163e30" strokeWidth="1.45"/>
      </pattern>
      <pattern id="dots" width="5" height="5" patternUnits="userSpaceOnUse">
        <circle cx="2" cy="2" r="1" fill="currentColor"/>
      </pattern>
      <pattern id="checker" width="22" height="22" patternUnits="userSpaceOnUse">
        <path d="M0 0h11v11H0zm11 11h11v11H11z" fill="currentColor"/>
      </pattern>
    </defs>
  </svg>
}

export function Guide({pose='walk'}){
  return <span className="guide"><Mascot size={80} pose={pose}/></span>
}
export function Arrow({up=false}){
  return <svg width="28" height="28" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
    <path d={up?'M6 22 22 6H6M22 6v16':'M2 14h23L15 4m10 10L15 24'}/>
  </svg>
}

export function Stamp({style}){
  return <span className="proof" aria-hidden="true">
    <svg viewBox="0 0 200 165" fill="none" stroke="currentColor" strokeWidth="5">
      <g filter="url(#bleed)" mask="url(#inking)">
        {style==='d'?<>
          <path d="M9 12H191V154H9Z" strokeWidth="9"/>
          <path d="M18 23h164v119H18z" strokeWidth="2"/>
          <path d="M25 82H175M139 28v104" strokeWidth="3"/>
          <text x="158" y="119" transform="rotate(-90 158 119)" fontSize="16" letterSpacing="2">FIELD 01</text>
          <text x="82" y="69" fontSize="23">STAMPY</text>
          <path d="M39 111h85m-30-18 30 18-30 17" strokeWidth="10"/>
        </>:style==='e'?<>
          <ellipse cx="100" cy="82" rx="94" ry="71" strokeWidth="6"/>
          <ellipse cx="100" cy="82" rx="86" ry="64" strokeWidth="2"/>
          <path d="M24 64h152M24 101h152" strokeWidth="3"/>
          <text x="100" y="54" fontSize="28" letterSpacing="2">Stampy</text>
          <text x="100" y="93" fontSize="28">No. 001</text>
          <text x="100" y="124" fontSize="15" letterSpacing="1">COLLECTED</text>
        </>:<>
          <path d="M25 82Q-6 27 58 38Q70-11 101 25Q153-16 149 36Q204 22 176 77Q216 115 153 121Q159 178 109 140Q75 183 57 133Q-2 145 25 82Z" strokeWidth="8"/>
          <path d="M82 35v26m36-26v26M67 100q32 50 66 0" strokeWidth="7"/>
          <text x="100" y="93" fontSize="23">STAMPY</text>
        </>}
      </g>
    </svg>
  </span>;
}

const ivory='#fffdf0',black='#131815';
function Graphic({i}){
  if(i===0)return <>
    <path d="M79 8 95 44 139 20 119 60 154 77 119 96 141 138 95 116 80 154 60 116 20 139 42 96 6 78 42 60 20 18 60 42Z" fill="#fc622c"/>
    <path d="M73 39h17v82H73zM41 72h80v17H41z" fill={black} transform="rotate(37 80 80)"/>
    <circle cx="80" cy="80" r="16" fill="#eadf4e"/>
  </>;
  if(i===1)return <>
    <path d="M18 21h125v120H18Z" fill="#d2f657"/>
    <path d="M145 42H70C11 42 13 115 67 115H130M106 85l28 30-28 27" fill="none" stroke="#173fe2" strokeWidth="19"/>
    <text x="96" y="88" fontSize="22">WALK</text>
  </>;
  return <>
    <ellipse cx="80" cy="80" rx="75" ry="57" fill="#ff9ace"/>
    {[0,1,2].map(t=><ellipse key={t} cx="80" cy="80" rx={64-t*8} ry={46-t*8} fill="none" stroke={black} strokeWidth="3"/>)}
    <text x="80" y="93" fontSize="42">S.P.</text>
  </>;
}
function Post({i}){
  if(i===0)return <>
    <path d="M27 10H133V150H27Z" fill="#f6e7c5" stroke="#9c3820" strokeWidth="6" strokeDasharray="4 4"/>
    <path d="M34 17h92v126H34Z" fill="#1d523d"/>
    <path d="M40 104L65 62l13 15 19-39 23 66Z" fill="#f2eacb"/>
    <circle cx="60" cy="47" r="14" fill="#ea8148"/>
    <text x="80" y="132" fontSize="17" fill={ivory}>FOREST</text>
  </>;
  if(i===1)return <>
    <path d="M10 58Q81-13 150 58v57q-73 54-140 0z" fill="#c34723"/>
    <path d="M39 62h61q-1 40-34 40T39 62m60 8q28-14 24 5-2 13-29 12M42 107h67" fill="none" stroke={ivory} strokeWidth="6"/>
    <text x="76" y="130" fontSize="16" fill={ivory}>Café</text>
  </>;
  return <>
    <path d="M80 5q74 36 57 106L80 154 22 111Q3 42 80 5Z" fill="#f9ce62"/>
    <path d="M79 28L45 95h68zm0 81v17" fill="#273e33" stroke="#273e33" strokeWidth="8"/>
    <path d="M82 64l-3 19" stroke={ivory} strokeWidth="4"/>
    <path d="M32 74 31 103 57 125m71-51 1 29-26 22" stroke={black} fill="none" strokeWidth="3"/>
  </>;
}
function Parade({i}){
  if(i===0)return <g stroke={black} strokeWidth="5" fill="#ff6439">
    <path d="M24 38L118 27Q130 122 69 120Q29 115 24 38Zm93 9q38-17 30 10-8 24-32 28M53 119q-18 22-38 6m70-8q-4 25 29 23"/>
    <path d="M52 58l2 15m31-19 2 15M53 86q17 19 33-4" stroke={black} fill="none"/>
  </g>;
  if(i===1)return <g stroke={black} strokeWidth="5" fill="#ffd826">
    <path d="M81 34Q108-13 121 31Q155 43 120 72Q157 101 116 112Q118 154 79 120Q39 155 42 110Q-5 96 42 67Q10 23 56 32Q69-5 81 34Z"/>
    <circle cx="79" cy="74" r="27" fill="#ffa3ae"/>
    <path d="M71 60v16m17-16v16M65 83q12 11 27 0" fill="none"/>
  </g>;
  return <g stroke={black} fill="#4a55c8" strokeWidth="5" strokeLinejoin="round">
    <path d="M13 84Q46 84 67 43Q100-13 126 44L114 108Q38 149 13 84Z"/>
    <path d="M120 45l32 21-36 4zm-44 75-2 25h20m9-32 7 19 20-6" fill="#ffde42"/>
    <circle cx="97" cy="43" r="7" fill={ivory}/>
    <path d="M89 70Q4 38 39 81Q58 99 89 70Z" fill="#ff8884"/>
  </g>;
}
export function Sticker({style,i}){
  const Cut={d:Graphic,e:Post,f:Parade}[style];
  return <svg className="sticker" viewBox="0 0 160 160" aria-hidden="true">
    <g filter={style==='d'?undefined:'url(#line)'}><Cut i={i}/></g>
  </svg>;
}
