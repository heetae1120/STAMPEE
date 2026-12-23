import type { MapItem } from '../api/demo';
import places from './seoul-samples.json';

// Locations only. Never insert examples into the demo's brands, campaigns or application state.
export const examples: MapItem[] = typeof __STAMPY_PAGES__ !== 'undefined' && __STAMPY_PAGES__
  ? places.map(({ name, category, address, district, lat, lng, placeId, month, reviews }, index) => ({
    campaigns: [],
    example: { month, reviews },
    venue: {
      id: 'sample-' + index, brandId: '', name, category: category === 'restaurant' ? 'restaurant' : 'cafe',
      region: { sido: '서울', sigungu: district }, address, roadAddress: address,
      latitude: lat, longitude: lng, isVerified: false, verificationStatus: 'demo', mapApproved: false, demo: true,
      naverPlaceUrl: placeId ? 'https://map.naver.com/p/entry/place/' + placeId
        : 'https://map.naver.com/p/search/' + encodeURIComponent(district + ' ' + name),
    },
  })) : [];

export const districts = [...new Set(examples.map(p => p.venue.region.sigungu))].sort((a, b) => a.localeCompare(b, 'ko'));
