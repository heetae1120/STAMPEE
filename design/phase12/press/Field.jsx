// Pen plates for the club's field guide. Coast contours and triangular hatched shade.
const ink='#163e30', stock='#fbf2d9', rust='#ac4225';
const coast=[
  'M13 179Q21 154 67 140L88 119Q79 85 149 70C202 49 231 113 285 97Q327 80 353 129L337 162Q300 174 351 209L385 226L341 238L322 253L253 242Q227 250 191 274Q154 293 108 274L79 247L42 250L25 217L47 203Z',
  'M44 213L11 186L28 148L70 149L88 112L126 99L150 68L203 83L254 30L278 41L270 87L312 114L338 93L366 127L337 176L390 209L368 231L322 232L285 263L265 246L218 281L153 271L97 299L67 277L93 247Z'
];
function Land({i}){
  return <>
    {[1.115,1.067,1.024,1].map((z,n)=>
      <path d={coast[i]} key={z} transform={`translate(200 180) scale(${z}) translate(-200 -180)`}
        fill={n===3?stock:'none'} stroke={ink} strokeWidth={n===3?3:1} strokeDasharray={n===0?'2 5':undefined}/>)}
    <path d={coast[i]} fill="url(#shading)"/>
  </>
}
function Cypress({x,y,s}){
  return <g transform={`translate(${x} ${y}) scale(${s})`} stroke={ink} strokeWidth="3">
    <path d="M0 0l1-23"/><path d="M1-10Q-20-18-5-88Q0-109 6-81Q22-16 1-10Z" fill={ink}/>
    <path d="M1-13L0-65" stroke={stock} strokeWidth="1.6"/>
  </g>
}
export function Cafe(){
  return <g stroke={ink} fill={stock} strokeWidth="3" strokeLinejoin="round">
    <Land i={0}/>
    <path d="M52 178L198 227 323 199 291 104 111 111Z" stroke="none"/>
    <Cypress x={81} y={204} s={1.13}/><Cypress x={103} y={201} s={1.6}/>
    <path d="M103 211V97l72-49 81 45v108z" fill={ink}/>
    <path d="M103 211V97l68-50 61 50v108z"/>
    <path d="M94 103l77-58 69 56m-138 22h131"/>
    <path d="M146 214v-36q4-29 34-23 16 3 16 20v34z" fill={ink}/>
    <path d="M147 208h50l-6-27h-43" stroke={stock} fill="none"/>
    <path d="M120 160v35h14v-35zm86 0v35h14v-35z" fill="url(#shading)"/>
    <path d="M104 123h128l8 19H98z" fill={rust} stroke={rust}/>
    {Array.from({length:8},(_,i)=><path key={i} d={`M${108+i*16} 124v17`} stroke={stock} strokeWidth="7"/>)}
    <path d="M151 81q-3 33 29 31 12 0 14-31zm44 4q19-7 12 8-4 6-15 6" fill={ink}/>
    <path d="M163 76q8-8 3-14m11 14 3-10" stroke={rust}/>
    <path d="M249 184v-65l30-37 37 48v59z"/>
    <path d="M234 128l43-51 48 51zm28 14h12v20h-12zm22 0h12v20h-12z" fill={ink}/>
    <path d="M54 216q112 10 276-13m-210 53q34 13 64 6m-54-18q22 6 44 4m39-19h44" strokeWidth="2" fill="none"/>
    <path d="M173 43V11" strokeWidth="2"/><path d="M173 11q17 11 42 3l-1 19q-18 8-41-3z" fill={rust} stroke="none"/>
  </g>
}
function Fir({x,y,s}){
  return <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M0 0v-98M0-100L-37-20L-20-26L-44-8H44L20-26L34-21Z" fill={ink}/>
    <path d="M0-82v72m-19-31 18 18 23-22M-12-58L1-44l12-20m-39 43 11 9m35-4 6-7" stroke={stock} strokeWidth="2" fill="none"/>
  </g>
}
export function Grove(){
  return <g stroke={ink} strokeWidth="2.8" fill={stock} strokeLinejoin="round">
    <Land i={1}/>
    <path d="M63 213L143 62l23 30 31-74 94 172z"/>
    <path d="M196 20l24 151 51-18-37-52zM143 62l4 54 20-20" fill="url(#shading)"/>
    <path d="M170 76l12-6 6 14 11-20 12 15 6-17"/>
    <circle cx="267" cy="72" r="23" stroke="none" fill={rust}/>
    <path d="M121 243q44-11 49-28t49-35m-58 74q38-4 31-30t41-39" fill="none" strokeWidth="6" stroke={stock}/>
    <Fir x={102} y={221} s={1.2}/><Fir x={152} y={210} s={.9}/>
    <Fir x={293} y={212} s={1.2}/><Fir x={335} y={211} s={.75}/>
    <path d="M180 211v-59l38-26 54 14v60z"/>
    <path d="M217 131l23 42v32l-60 8v-44z"/>
    <path d="M168 173l45-57 46 6 26 44-45 6-26-42-35 43Z" fill={rust}/>
    <path d="M198 208v-30l17-2v31zm51-31h11v11h-11z" fill={ink}/>
    <path d="M94 237l32-4m-25 10 14-2m101-8 63-14m-34 14 38-7" strokeWidth="2"/>
  </g>
}
