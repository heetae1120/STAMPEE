import { essentials, objects, collect } from './print';

// The actual catalog and its rules remain in data/catalog. A locked die uses the same alpha.
export const STICKER_ART: Record<string, string> = { ...essentials, ...objects, ...collect };

interface StickerProps {
  art: string;
  size?: number;
  locked?: boolean;
  tilt?: number;
  className?: string;
  label?: string;
}

export function Sticker({ art, size = 72, locked, tilt = 0, className = '', label }: StickerProps) {
  return (
    <svg className={'sticker ' + (locked ? 'is-locked ' : '') + className} viewBox="-10 -10 120 120" width={size} height={size}
      role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}
      style={tilt ? { rotate: tilt + 'deg' } : undefined}>
      <g filter={locked ? 'url(#f-silhouette)' : undefined}>
        <image width="100" height="100" href={new URL(STICKER_ART[art] ?? STICKER_ART.star, import.meta.url).href} />
        {art === 'medal' && <text x="53" y="82" textAnchor="middle" fontFamily="var(--f-en)" fontSize="13" fill="white" stroke="black" strokeWidth="3" paintOrder="stroke">S.P.</text>}
        {art === 'compass' && <g transform="rotate(-10 67 83)">
          <rect x="43" y="74" width="48" height="17" />
          <text x="67" y="87" textAnchor="middle" fontFamily="var(--f-en)" fontSize="13" fill="white">WALK</text>
        </g>}
      </g>
    </svg>
  );
}
