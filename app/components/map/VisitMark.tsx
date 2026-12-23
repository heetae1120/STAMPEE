import type { Venue } from '../../api/types';

// A two-character typesetting study for shops without a sourced logo.
// The map HTML and the React detail must always use the same artwork.
export function markOf(venue: Venue) {
  const letters = Array.from(venue.name.replace(/[^가-힣a-z0-9]/gi, '')).slice(0, 2).join('').toUpperCase();
  const seed = Array.from(venue.name).reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 24, 0);
  return {
    image: venue.representativeImage,
    letters,
    style: venue.representativeImage ? 'mark-image' : 'mark-tone-' + seed % 8 + ' mark-type-' + seed % 3,
  };
}

export function VisitMark({ venue }: { venue: Venue }) {
  const mark = markOf(venue);
  return <span aria-hidden="true" className={'visit-mark ' + mark.style}>
    {mark.image ? <img src={mark.image} alt="" /> : mark.letters}
  </span>;
}
