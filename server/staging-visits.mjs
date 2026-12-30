// Source: main a62e550, app/data/seoul-samples.json and app/data/pages-visit.ts.
// Read-only, with no campaign IDs, dates, brand accounts, ledger or application records.
import places from '../app/data/seoul-samples.json' with { type: 'json' };

const pizza = {
  name: '마이트피자', category: 'restaurant', district: '은평구',
  address: '서울 은평구 증산로21길 8-5 1층', lat: 37.5960897, lng: 126.9138359,
  photo: '/assets/venues/might-pizza.webp',
  brief: {
    title: '서울 은평구 마이트피자 방문 체험단', benefit: '피자 시식 체험 예시 · 메뉴와 제공 범위 미정',
    channels: ['blog', 'instagram'],
    mission: ['블로그 또는 인스타그램 한 곳에 방문 후기 1건 작성',
      '선택한 피자와 도우의 식감, 토핑의 조합을 소개해 주세요.',
      '음식을 제공받았다면 그 사실을 글 첫머리에 밝히고 솔직하게 작성해 주세요.']
  }
};

const logos = {스타벅스:'starbucks', 맥도날드:'mcdonalds', 하이디라오:'haidilao',
  쉐이크쉑:'shakeshack', 던킨:'dunkin', 블루보틀:'bluebottlecoffee'};
export const visitExamples = [pizza, ...places.map(place => {
  const brand = place.name.split(' ')[0];
  return Object.hasOwn(logos, brand)
    ? {...place, logo: '/assets/venues/marks/' + logos[brand] + '.svg'} : place;
})];
