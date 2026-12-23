import type { CampaignQuery, MapItem } from '../api/demo';
import type { Campaign } from '../api/types';
import { venueById, venueCategoryLabel } from './catalog';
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
export function visitUrl(query: URLSearchParams, name?: string, view: 'map' | 'list' = 'map') {
  const next = new URLSearchParams(query);
  next.set('view', view);
  if (name) next.set('visit', name);
  else next.delete('visit');
  return '/experiences/?' + next.toString();
}

// Campaigns have already passed the catalog's status, search and sort rules.
// Undated previews follow them and cannot match a scheduled recruitment status.
export function catalogEntries(campaigns: Campaign[], { category, status, q, kind, district }:
  CampaignQuery & { kind: string; district: string }): (Campaign | MapItem)[] {
  const scheduled = campaigns.filter(c =>
    (kind === 'all' || kind === c.kind) && (!district || venueById(c.venueId)?.region.sigungu === district));
  if (kind === 'delivery' || status !== 'all' || (category !== 'all' && category !== 'food')) return scheduled;
  const term = q?.trim().toLowerCase();
  const previews = examples.filter(({ venue }) =>
    (!district || venue.region.sigungu === district) &&
    (!term || [venue.name, '방문 체험단', venue.address, venueCategoryLabel(venue.category)].join(' ').toLowerCase().includes(term)));
  return [...scheduled, ...previews];
}
