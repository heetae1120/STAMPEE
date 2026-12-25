import { C } from './palette';

// Small atlas marks for the shop and the person who records a visit.
export function SignupMark({business}:{business:boolean}) {
  return <svg viewBox="0 0 72 64" width="72" height="64" aria-hidden="true" fill={C.ink}>
    {business ? <g transform="rotate(4 36 32)">
      <path fill={C.pink} d="M10 21h52v36H10z"/>
      <path d="M9 56h55v4H9zM17 56V41a7 7 0 0 1 14 0v15zm20-22h19v15H37z"/>
      <path d="M46 34v15m-9-8h19" stroke={C.cream} strokeWidth="2"/>
      <path fill={C.butter} d="M14 6h44l9 17H5z"/>
      {[0,1,2,3,4].map(i=><path key={i} fill={i%2?C.ivory:C.grape}
        d={`M${14+i*8.8} 6h8.8L${5+(i+1)*12.4} 23v1a6.2 6.2 0 0 1-12.4 0v-1z`}/>)}
    </g> : <g transform="rotate(-7 36 32)">
      <path d="M10 11h12v8H10zm18 6 5-10h15l5 10h10v39H5V17z"/>
      <path d="M5 23h58v28H5z" fill={C.grape}/>
      <circle cx="37" cy="36" r="18" fill={C.butter}/>
      <circle cx="37" cy="36" r="12"/>
      <circle cx="33" cy="32" r="4" fill={C.ivory}/>
      <path fill={C.ivory} d="M9 27h8v6H9z"/>
      <path d="M59 12l5-9m-1 13 8-3" stroke={C.grape} strokeWidth="3"/>
    </g>}
  </svg>;
}
