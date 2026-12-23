import type { MapItem } from '../api/demo';
import places from './seoul-samples.json';

const logos = [
  ['스타벅스', 'starbucks'], ['맥도날드', 'mcdonalds'], ['하이디라오', 'haidilao'],
  ['쉐이크쉑', 'shakeshack'], ['던킨', 'dunkin'], ['블루보틀', 'bluebottlecoffee'],
];

function brandImage(name: string) {
  const logo = logos.find(([brand]) => name.startsWith(brand + ' '));
  return logo ? 'assets/venues/marks/' + logo[1] + '.svg' : undefined;
}

// Preview only. Never insert examples into the demo's brands, campaigns or application state.
export const examples: MapItem[] = typeof __STAMPY_PAGES__ !== 'undefined' && __STAMPY_PAGES__
  ? places.map(({ name, category, address, district, lat, lng, placeId, month, reviews }, index) => ({
    campaigns: [],
    example: { month, reviews, quota: 20 },
    venue: {
      id: 'sample-' + index, brandId: '', name, representativeImage: brandImage(name), category: category === 'restaurant' ? 'restaurant' : 'cafe',
      region: { sido: '서울', sigungu: district }, address, roadAddress: address,
      latitude: lat, longitude: lng, isVerified: false, verificationStatus: 'demo', mapApproved: false, demo: true,
      naverPlaceUrl: placeId ? 'https://map.naver.com/p/entry/place/' + placeId
        : 'https://map.naver.com/p/search/' + encodeURIComponent(district + ' ' + name),
    },
  })) : [];

export const districts = [...new Set(examples.map(p => p.venue.region.sigungu))].sort((a, b) => a.localeCompare(b, 'ko'));

// Query-based details survive a cold GitHub Pages load without a server rewrite.
// Names are unique in this catalog. Preserve map filters for the return link.
export function visitUrl(query: URLSearchParams, name?: string) {
  const next = new URLSearchParams(query);
  next.set('view', 'map');
  if (name) next.set('visit', name);
  else next.delete('visit');
  return '/experiences/?' + next.toString();
}
