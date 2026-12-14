// Atlas plates. The two contours deliberately use different families of curves.
const coast='M30 142C6 98 61 55 116 76C135 7 218 12 254 64Q297 50 341 75C403 112 386 170 336 175C344 211 392 198 381 244Q372 292 299 272C289 316 200 319 169 279C91 311 10 275 18 223C25 178 83 176 30 142Z';
const canopy='M18 190C-2 159 41 141 67 136Q37 78 104 76C112 16 168 8 199 63C258 -6 307 51 298 95C387 53 397 134 336 158C422 178 381 266 319 241Q323 330 240 291Q212 325 166 280C102 331 56 279 82 235Q24 248 18 190Z';
const green='#006848',pink='#ff99c8',black='#161a17',yellow='#ffdc39',milk='#fff8e7';
const repeat=(n:number,fn:(i:number)=>React.ReactNode)=>Array.from({length:n},(_,i)=><g key={i}>{fn(i)}</g>);

function Plant({x,y,k=1}:{x:number;y:number;k?:number}){
  return <g transform={`translate(${x} ${y}) scale(${k})`} fill={black}>
    <path d="M0 0Q-33-5-23-27Q-5-26-1-3Q-18-39 4-42Q15-38 4-6Q7-31 24-30Q31-10 0 0"/>
  </g>
}
export function Cafe(){
  return <g fill={black}>
    <path d={coast} transform="translate(6 7)" stroke={black} strokeWidth="2"/>
    <path d={coast} fill={pink}/>
    <path d="M25 240C82 247 139 243 175 212S275 181 317 240L350 284" stroke={milk} strokeWidth="16" fill="none"/>
    <path d="M77 112l35-59 60 20 17 86-123 24z" fill={yellow}/>
    <path d="M58 112l54-63 47 49z"/>
    <path d="M92 129l13-2v21l-13 3zm27-6 13-2v21l-13 3z"/>
    <path d="M249 118q73-9 92 1v69l-81-4z" fill="#ff5221"/>
    <path d="M265 120l36-48 57 47z"/>
    {repeat(3,i=><path d={`M${280+22*i} 136 h10v20h-10z`} fill={milk}/>)}
    <path d="M158 45c-20-17 20-20 1-38M186 48c-23-19 24-22 5-42M213 45c-11-11 14-20 8-27" fill="none" stroke={milk} strokeWidth="6"/>
    <path d="M218 76c40-27 62-15 55 7-5 16-26 24-56 26" fill="none" stroke={black} strokeWidth="13"/>
    <path d="M120 62q61-14 117-3l-6 44-13 25-68 4-27-26z" fill={milk}/>
    <ellipse cx="178" cy="64" rx="56" ry="9"/>
    <path d="M133 102h102l20 104-120 7z" fill={milk}/>
    <path d="M143 211v-42a18 18 0 0 1 36 0v40zm52-55h43v30h-43z"/>
    <path d="M221 156v30m-26-14h43" stroke={milk} strokeWidth="3"/>
    <path d="M118 102l124-1 24 31H99z" fill={milk}/>
    {repeat(7,i=><path fill={i%2?milk:'#fb491c'} d={`M${118+i*18} 102 h18L${99+(i+1)*24} 131v3q-11 20-24 0v-3Z`}/>)}
    <path d="M93 217l182-10v8L93 226z"/>
    <g transform="translate(306 184)">
      <path d="M0 0l-2 52" stroke={black} strokeWidth="4"/>
      <path d="M-39 9Q-18-27 7-24Q33-23 42 5Z" fill={yellow}/>
      <path d="M-14 8Q-9-17 7-24L15 6Z" fill={milk}/>
      <path d="M-20 37h37v6h-37zm-4 11h7v11h-7zm38 0h7v11h-7z"/>
    </g>
    <Plant x={77} y={224} k={1.05}/><Plant x={256} y={269} k={.75}/>
    <Plant x={307} y={78} k={.6}/>
    <g fill="none" stroke={black} strokeWidth="2.8">
      <path d="M43 120l13-8m-7 17l12-7m49 144l18-3m71 21l15-10m-2 14l15-11M335 94l4-11m5 16l6-11"/>
    </g>
  </g>
}

function Tree({x,y,type=0,scale=1}:{x:number;y:number;type?:number;scale?:number}){
  return <g transform={`translate(${x} ${y}) scale(${scale})`}>
    <path fill={type===1?black:green} d={[
      'M-26-21C-68-21-64-82-37-81C-61-121-6-132 10-113C51-132 63-83 39-79C74-56 47-5 9-22Z',
      'M-36-11L-18-49H-32L-9-84H-21L1-133L28-84H12L35-50H18L43-11Z',
      'M-35-19Q-65-34-24-120Q8-178 28-109Q67-7 2-21Z'
    ][type]}/>
    <path d="M0 0L1-86M0-40l-18-20m19 8 16-19" fill="none" stroke={type===1?'#c5ee54':black} strokeWidth="5"/>
  </g>
}
export function Grove(){
  return <g fill={black}>
    <path d={canopy} transform="translate(6 7)"/>
    <path d={canopy} fill="#c1ea47"/>
    <path d="M33 206c19-60 72-70 112-55 36-53 102-40 122-20 92-6 116 77 47 94q-104 59-189 19Z" fill="#8bcb39"/>
    <path d="M209 195c-77 34 32 44 12 62q-13 10-67 23l19 10q86-11 76-42c-6-14-85-12-27-51z" fill={milk}/>
    <Tree x={120} y={156} type={2} scale={.84}/><Tree x={158} y={131} type={1} scale={.85}/>
    <Tree x={282} y={159} scale={1.03}/><Tree x={88} y={208} scale={.79}/>
    <Tree x={316} y={204} type={1} scale={.85}/>
    <path d="M199 101V31" stroke={black} strokeWidth="4"/>
    <path d="M201 31l64 16-64 18z" fill="#ff6027"/>
    <path d="M198 91l50 24 40 87-161 13z" fill="#ff6427"/>
    <path d="M198 91l25 116-106 9z" fill={yellow}/>
    <path d="M198 91l-12 119-32 3z"/>
    <path d="M198 91l-8 30 21 87 12-1z" fill={milk}/>
    <path d="M211 98l30 108 13-1-29-100M237 112l28 92h9l-27-90" fill={milk}/>
    <path d="M105 224l93-133 106 118" stroke={black} strokeWidth="2" fill="none"/>
    <Plant x={286} y={247} k={.78}/><Plant x={136} y={263} k={.68}/>
    <path d="M98 251l7-5m0 9 6-5m161 27 7-6m0 9 8-6M43 179l-3-16m13 15 4-10" stroke={green} strokeWidth="4"/>
  </g>
}
