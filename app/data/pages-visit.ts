import type { Brand, Venue } from '../api/types';
import type { Seed } from './catalog';

const name = '마이트피자';
const brandId = 'might-pizza';
const venueId = 'v-might-pizza';
const district = '서울 은평구';
const roadAddress = '서울 은평구 증산로21길 8-5';
const logo = 'assets/venues/might-pizza.webp';

export const pizzaBrand: Brand = {
  id: brandId, name, tagline: district,
  intro: '은평구에서 피자를 맛보고 방문 후기를 남기는 체험 예시입니다.', demo: true,
};

export const pizzaVenue: Venue = {
  id: venueId, brandId, name, category: 'restaurant',
  address: '서울 은평구 증산로21길 8-5 1층', roadAddress, representativeImage: logo, region: { sido: '서울', sigungu: '은평구' },
  // NAVER Geocoding, 2026-12-23, road address without the floor. See docs/NAVER_MAPS_SETUP.md.
  latitude: 37.5960897, longitude: 126.9138359, buildingPreview: true,
  demo: true, verificationStatus: 'demo', mapApproved: false, isVerified: false,
};

export const pizzaVisit: Seed = {
  slug: 'might-pizza', brandId, venueId, location: district, image: logo,
  title: '서울 은평구 마이트피자 방문 체험단', category: 'food', kind: 'visit',
  summary: '은평구 마이트피자에서 피자 한 조각을 맛본다면 어떤 점을 소개하고 싶나요? 도우의 식감부터 토핑의 조합까지, 처음 방문하는 분께 도움이 될 이야기를 들려주세요.',
  benefit: '피자 시식 체험 예시 · 메뉴와 제공 범위 미정',
  channels: ['blog', 'instagram'], quota: 20, baseDate: '2026-12-23', start: 0, end: 6, stamps: 3, stickerId: 'st-bread',
  eligibility: ['서울 은평구 매장 방문이 가능한 분'],
  conditions: ['블로그 또는 인스타그램 한 곳에 방문 후기 1건 작성'],
  mission: ['선택한 피자와 도우의 식감, 토핑의 조합을 소개해 주세요.', '음식을 제공받았다면 그 사실을 글 첫머리에 밝히고 솔직하게 작성해 주세요.'],
  notices: ['체험용 공고입니다. 실제 모집, 예약이나 무료 제공은 진행하지 않습니다.'],
};
