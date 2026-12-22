import type { CategoryId } from '../api/types';
import { Cafe, Grove } from './Atlas';
import { C } from './palette';

// Six independent, two-dimensional print plates. Each keeps its own coastline
// and can be used in the directory, the large map or a small profile tile.
const ink = C.ink, paper = C.cream, pink = C.pink, lime = C.lime, orange = C.coral;

function Perfume() {
  return <>
    <path fill={C.butter} d="M183 3C277 12 363 78 339 186C414 275 274 319 210 293C131 354-8 253 46 187C-5 108 96 8 183 3Z"/>
    <path fill={orange} d="M182 270C107 225 17 228 48 130C127 120 203 182 182 270M215 268Q179 129 340 122Q389 219 215 268"/>
    <path fill={ink} d="M181 271Q106 211 67 151L193 254M221 259L317 159L229 282M145 36H247V78H145Z"/>
    <path fill={pink} d="M152 33h90v28h-90zM170 76h53v50h-53z"/>
    <path d="M114 152l51-45h65l48 45v109H114z" fill={paper} stroke={ink} strokeWidth="9"/>
    <path fill={pink} d="M122 155h148v96H122z"/>
    <path d="M166 225q0-63 30-56t30 56z" fill={ink}/>
    <path fill={C.grape} d="M267 35q-40 13 2 35l58 19V37z"/>
    <path d="M80 51l61 49M57 82l64 38m-79-6 57 21" stroke={ink} strokeWidth="7"/>
    <circle cx="90" cy="231" r="18" fill={lime}/>
  </>;
}
function Garden() {
  return <>
    <path fill={C.mint} d="M49 106L226 19L385 133L297 282L164 313L12 203Z"/>
    <path fill="none" d="M93 143L243 227L333 157M73 176l168 96" stroke={paper} strokeWidth="18"/>
    <path d="M115 174V97L204 24L298 105V207H115Z" fill={paper} stroke={ink} strokeWidth="9"/>
    <path d="M115 103H298M205 28V207M161 62V207M250 70V207" stroke={ink} strokeWidth="7"/>
    <path fill={C.grape} d="M139 196q89-76 139 0zM235 194Q244 118 197 126Q172 174 235 194"/>
    <path d="M63 132v53M336 157v55M143 218v44" stroke={ink} strokeWidth="9"/>
    {[[63,111],[334,131],[143,201]].map(([x,y])=><g key={x} transform={`translate(${x} ${y})`}>
      <circle cy="-19" r="25" fill={orange}/><circle cx="-19" cy="9" r="26" fill={orange}/><circle cx="21" cy="9" r="26" fill={orange}/>
      <circle r="15" fill={C.butter}/>
    </g>)}
    <path d="M281 268l25-24m-14 34 25-24" stroke={ink} strokeWidth="6"/>
  </>;
}
function Textile() {
  return <>
    <path fill={pink} d="M16 215L51 86L145 76L177 12L352 68L326 124L392 151L350 262L217 301L159 269L97 301Z"/>
    <path d="M55 111l288 84M42 157l285 87" stroke={paper} strokeWidth="24"/>
    <g transform="rotate(-12 176 151)">
      <path d="M119 122C119-11 240-9 240 122" fill="none" stroke={ink} strokeWidth="18"/>
      <path fill={orange} d="M77 96H278L304 254H54Z"/>
      <path d="M64 146H288M60 184H294M56 222H300" stroke={C.butter} strokeWidth="22"/>
      <path fill={ink} d="M77 96H278V113H77ZM143 254V182Q178 131 214 182V254Z"/>
    </g>
    <path d="M267 80l48 77 17-78-63 16 71 8-21-61z" fill={C.grape}/>
    <path d="M341 173l-37 77" stroke={ink} strokeDasharray="9 6" strokeWidth="8"/>
  </>;
}
function Harbor() {
  return <>
    <path fill={C.sky} d="M28 101L195 26L371 108L310 132L388 181L253 299L105 282L14 229L117 167Z"/>
    <path d="M101 225L221 277L346 178M66 108L160 154" stroke={paper} strokeWidth="16" fill="none"/>
    <path d="M85 195l55-109h36l55 109z" fill={ink}/>
    <path d="M70 78Q138 185 244 40Z" fill={C.butter} transform="rotate(14 157 92)"/>
    <path d="M147 94L105 40M235 87Q294 84 307 128M240 51Q329 50 346 129" fill="none" stroke={ink} strokeWidth="9"/>
    <circle cx="104" cy="40" r="21" fill={orange}/>
    <path d="M201 135h98v88H201z" fill={lime} stroke={ink} strokeWidth="8"/>
    <path d="M216 172h66m-66 19h66" stroke={ink} strokeWidth="7"/>
    <path d="M47 237q12 16 24 0t25 0M189 263q12 16 24 0t25 0" fill="none" stroke={C.grape} strokeWidth="8"/>
  </>;
}
const plates = {food: Cafe, living: Grove, beauty: Perfume, home: Garden, fashion: Textile, tech: Harbor};
export function Island({cat, size = 220, className = ''}: {cat: CategoryId; size?: number; className?: string; top?: string; side?: string}) {
  const Art = cat === 'etc' ? null : plates[cat];
  return <svg className={'island '+className} viewBox="0 0 400 320" width={size} height={size*.8} aria-hidden="true">
    {Art ? <Art/> : <g fill={ink}><circle cx="200" cy="160" r="132" fill={C.butter}/><path d="M77 150H290M221 80L299 150L221 220" stroke={ink} strokeWidth="24" fill="none"/></g>}
  </svg>;
}
