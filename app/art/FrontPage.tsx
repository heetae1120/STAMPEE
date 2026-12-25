import pastry from './print/food.webp';

// The masthead uses the proportions of the approved 2048px-wide cover.
// Outlines keep the tight spacing identical while the web fonts load.
export function Masthead() {
  return <svg viewBox="48 42 1951 235" fill="currentColor" aria-hidden="true">
    <path d="M310 117H225C223 103 203 95 178 95C154 95 141 101 141 111C141 122 158 125 202 130C284 138 317 154 317 200C317 252 270 276 183 276C103 276 52 254 48 200H133C136 215 155 223 184 223C215 223 229 217 229 206C229 195 209 192 166 188C94 181 53 168 53 117C53 68 103 43 177 43C255 43 306 65 310 117Z"/>
    <path d="M316 48H576V107H490V271H402V107H316Z"/>
    <path fillRule="evenodd" d="M528 271L630 48H743L844 271H750L735 237H637L623 271ZM657 184H715L686 111Z"/>
    <path d="M852 271V48H970L1027 178L1084 48H1200V271H1121V139L1061 271H993L933 139V271Z"/>
    <path fillRule="evenodd" d="M1228 271V48H1390C1452 48 1490 76 1490 130C1490 182 1451 211 1390 211H1315V271ZM1315 156H1368C1391 156 1402 147 1402 130Q1402 104 1368 104H1315Z"/>
    {[1504,1762].map(x => <path key={x} transform={`translate(${x} 0)`} d="M0 48H234V104H88V132H221V184H88V215H237V271H0Z"/>)}
  </svg>;
}

export function StampShape() {
  return <path fill="currentColor" d="M32 0a15 15 0 0 0-12 24c9 12 7 22-2 22H8q-8 0-8 9v7h64v-7q0-9-8-9H46c-9 0-11-10-2-22A15 15 0 0 0 32 0ZM4 66h56v4H4Z"/>;
}

export function TrailPrint() {
  return <svg className="front-print" viewBox="0 0 650 252" aria-hidden="true">
    <defs>
      <filter id="ink-edge" x="-10%" y="-10%" width="120%" height="120%">
        <feTurbulence baseFrequency=".046" numOctaves="3" seed="13" result="grain"/>
        <feDisplacementMap in="SourceGraphic" in2="grain" scale="23" xChannelSelector="R" yChannelSelector="G"/>
      </filter>
      <filter id="pastry-ink" colorInterpolationFilters="sRGB">
        <feColorMatrix values="1.05 0 0 0 0  .87 0 0 0 0  .21 0 0 0 0  0 0 0 1 0"/>
      </filter>
      <clipPath id="pastry-outline">
        <path d="M58 294Q47 237 85 203Q111 143 173 125Q204 94 249 100Q292 99 320 119Q375 140 392 206Q401 228 375 225Q318 205 285 238Q275 253 256 256Q211 294 165 298L99 350Q62 351 58 294Z"/>
      </clipPath>
    </defs>
    <path filter="url(#ink-edge)" fill="var(--grape)" d="M23 278Q-19 198 41 165L98 113Q138 44 233 37L371 3Q420 -17 509 -18L604 39Q658 82 593 134Q562 200 489 223L374 262Z"/>
    <g transform="translate(41 -47) scale(.77 .67)">
      <image href={new URL(pastry, import.meta.url).href} width="480" height="426" clipPath="url(#pastry-outline)" filter="url(#pastry-ink)"/>
    </g>
    <g fill="none" stroke="var(--ivory)">
      <path strokeWidth="9" strokeDasharray="15 14" d="M153 192C247 246 298 224 327 150Q359 59 450 75"/>
      <path strokeWidth="12" d="M465 54l46 46m0-46-46 46"/>
    </g>
    <g color="var(--ivory)" transform="translate(448 132) rotate(24) scale(.8)"><StampShape/></g>
  </svg>;
}

export function StampTag() {
  return <svg className="front-tag" viewBox="0 0 106 135" aria-hidden="true">
    <rect width="106" height="135" rx="12" fill="var(--ink)"/>
    <g color="var(--ivory)" transform="translate(18 16) scale(1.1)"><StampShape/></g>
    <text x="53" y="120" textAnchor="middle" fontSize="12" fontWeight="800" letterSpacing=".2" fill="var(--ivory)">STAMP HERE</text>
  </svg>;
}
