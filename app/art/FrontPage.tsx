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

export function StampTag() {
  return <svg className="front-tag" viewBox="0 0 106 135" aria-hidden="true">
    <rect width="106" height="135" rx="12" fill="var(--ink)"/>
    <g color="var(--ivory)" transform="translate(18 16) scale(1.1)"><StampShape/></g>
    <text x="53" y="120" textAnchor="middle" fontSize="12" fontWeight="800" letterSpacing=".2" fill="var(--ivory)">STAMP HERE</text>
  </svg>;
}
