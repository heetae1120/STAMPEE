import proof from './atlas-ink.webp';

// Esbuild emits the texture next to app.css. JS chunks can live one directory deeper.
const inkUrl = new URL(proof, import.meta.url).href;

/** Shared SVG filters, mounted once by the layout. */
export function ArtDefs() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute', overflow: 'hidden' }} aria-hidden="true" focusable="false">
      <defs>
        <pattern id="print-dots" patternUnits="userSpaceOnUse" width="4" height="4">
          <path d="M1 1h.01M3 3h.01" stroke="black" strokeWidth="1.25" strokeLinecap="round"/>
        </pattern>
        <pattern id="print-check" patternUnits="userSpaceOnUse" width="12" height="12">
          <path fill="white" d="M0 0H12V12H0Z"/><path d="M0 0H6V6H0ZM6 6H12V12H6Z"/>
        </pattern>
        <filter id="atlas-pressure" colorInterpolationFilters="sRGB">
          <feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  -2 -2 -2 0 1.08" />
        </filter>
        <pattern id="atlas-ink" patternUnits="userSpaceOnUse" width="125" height="121">
          <image href={inkUrl} width="125" height="121" preserveAspectRatio="none" filter="url(#atlas-pressure)" />
        </pattern>
        <mask id="atlas-print" maskUnits="userSpaceOnUse" width="200" height="165">
          <rect width="200" height="165" fill="url(#atlas-ink)" />
        </mask>
        {/* Die-cut paper sticker: white border + soft drop shadow. */}
        <filter id="f-sticker" x="-30%" y="-30%" width="160%" height="160%" colorInterpolationFilters="sRGB">
          <feMorphology in="SourceAlpha" operator="dilate" radius="5.5" result="edge" />
          <feFlood floodColor="#ffffff" />
          <feComposite in2="edge" operator="in" result="white" />
          <feGaussianBlur in="edge" stdDeviation="2.6" />
          <feOffset dy="3.2" result="blur" />
          <feFlood floodColor="#111510" floodOpacity=".24" />
          <feComposite in2="blur" operator="in" result="shadow" />
          <feMerge><feMergeNode in="shadow" /><feMergeNode in="white" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
        {/* Missing sticker: flat paper-coloured silhouette. */}
        <filter id="f-silhouette" colorInterpolationFilters="sRGB">
          <feFlood floodColor="#bbbcbf" />
          <feComposite in2="SourceAlpha" operator="in" />
        </filter>
        <filter id="f-soft" x="-20%" y="-20%" width="140%" height="160%">
          <feGaussianBlur in="SourceAlpha" stdDeviation="3" />
          <feOffset dy="4" />
          <feComponentTransfer><feFuncA type="linear" slope=".18" /></feComponentTransfer>
          <feMerge><feMergeNode /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>
    </svg>
  );
}
