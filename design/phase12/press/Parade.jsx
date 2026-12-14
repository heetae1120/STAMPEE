// A café with a cup for a roof, and a walking park with very long legs.
const k='#181821',white='#fffae8',blue='#384bc4',red='#ff5229',lemon='#ffdc27',green='#13864b';
export function Cafe(){
  return <g stroke={k} fill={white} strokeLinejoin="round" strokeLinecap="round" strokeWidth="4.7">
    <path d="M13 219C7 179 81 177 102 184Q146 110 229 156C263 133 337 149 336 199Q408 215 373 264C356 289 270 273 246 296C203 332 145 279 103 291C44 307 4 271 21 241Z" fill="#ff9998"/>
    <path d="M16 245Q77 280 109 240T212 253T330 229L375 244" fill="none" stroke={white} strokeWidth="13"/>
    <path d="M121 230L108 125L264 118L278 219Z" fill={lemon}/>
    <path d="M256 56C333 9 348 97 273 113L260 98C311 84 316 36 267 76Z"/>
    <path d="M101 42Q196 28 285 46Q283 145 194 141Q120 143 101 42Z"/>
    <ellipse cx="192" cy="46" rx="91" ry="13" fill={k}/>
    <path d="M158 90q14 23 30 0m24-2q16 18 31-1" fill="none"/>
    <path d="M151 32C113 14 170 19 146 2M197 32Q186 28 194 18T187 4" strokeWidth="6" fill="none"/>
    <path d="M111 127l157-14 35 43-210 11z" fill={blue}/>
    {Array.from({length:8},(_,i)=><g key={i} transform={`rotate(-3 193 147) translate(${93+26*i} 161)`}>
      <path stroke="none" fill={i%2?white:blue} d={`M-1 0L${(4-i)*6} -40h20l${(i-3)*6} 40q-10 23-26 0Z`}/>
      <path d="M0 0q13 22 26 0" fill="none"/>
    </g>)}
    <path d="M149 228l1-40 64-5 2 41z" fill={white}/>
    <path d="M175 225l-2-39m29-2-18 40m49-2-1-38 28-2 2 37" fill={k}/>
    <path d="M107 234l177-13" strokeWidth="8"/>
    <g fill={red}>
      <path d="M56 242v-74m-46 14q26-60 84-15z"/>
      <path d="M53 156q-26 0-28-16" fill="none"/>
    </g>
    <path d="M40 199l39-8M42 223l-2-24m22 44-1-46"/>
    <path d="M329 255l-4-39" fill="none" />
    <path d="M325 217Q256 188 318 176Q299 133 337 147Q347 110 368 133Q395 148 369 170Q397 211 325 217Z" fill={green}/>
    <path d="M85 266l15-10m-4 15 13-9m141 12 17-16m1 11 12-11" fill="none"/>
  </g>
}
export function Grove(){
  return <g stroke={k} strokeLinejoin="round" strokeLinecap="round" strokeWidth="4.7" fill={white}>
    <path d="M13 238C12 203 45 198 81 205C92 132 173 111 214 174Q336 119 374 199C429 308 291 267 240 301C196 330 171 284 114 295Q14 312 13 238Z" fill="#bedc41"/>
    <path d="M100 265Q137 240 238 252T367 224" fill="none" stroke={white} strokeWidth="11"/>
    <path d="M85 195Q87 258 57 243L39 241M129 202Q104 255 129 258L153 261" fill="none" strokeWidth="7"/>
    <path d="M32 251Q38 220 64 238L65 254ZM125 266Q147 235 162 267Z" fill={blue}/>
    <path d="M60 201L43 97L139 102L160 213Z" fill={red}/>
    <path d="M34 111L73 43L167 118Z" fill={white}/>
    <path d="M61 43V20h15v19M83 161h38v44l-39-5zM57 76l31-9" fill={k}/>
    <path d="M236 191q-30 6-36 48l41 0 16-50 10 48 36-9-20-74" fill={white}/>
    <path d="M222 158L251 100L280 125L321 75" fill="none" strokeWidth="14"/>
    <path d="M216 185Q125 213 140 155C102 143 121 92 150 92Q110 54 163 41C176-3 236 7 235 51C255-1 336 7 323 65Q390 53 371 102C426 132 344 217 299 169C274 215 240 208 216 185Z" fill={green}/>
    <path d="M178 71l7 24m33-31 6 24M184 119q25 28 56-5" fill="none" stroke={white} strokeWidth="7"/>
    <path d="M270 138q58 20 46 94l39-2-12-114z" fill={k}/>
    <path d="M306 128l27-70" fill="none"/>
    <path d="M322 88C280 119 262 75 294 61C254 48 293 3 317 37Q349-9 368 29Q386 46 348 60Q397 54 380 86Q357 116 337 87Q319 118 302 104Z" fill={lemon}/>
    <ellipse cx="325" cy="61" rx="15" ry="19" fill={k}/>
    <path d="M188 267l15-9m-3 16 12-6m128-14 13-7" fill="none"/>
  </g>
}
