import type { Brand, Campaign } from '../api/types';

// Sample terms for the static catalog only. No fulfillment or live brand accounts.
export const productBrands: Brand[] = [
  { id: 'reqm', name: '리큐엠', tagline: '충전 액세서리', intro: '보조배터리와 유무선 충전기를 소개해요.', demo: true },
  { id: 'pulio', name: '풀리오', tagline: '생활용품', intro: '미니 마사지건과 전용 파우치를 소개해요.', demo: true },
  { id: 'granhand', name: '그랑핸드', tagline: '공간 향기', intro: '사쉐 두 개가 담긴 선물 세트를 소개해요.', demo: true },
  { id: 'polo', name: '폴로 랄프 로렌', tagline: '패션 잡화', intro: '면 혼방 양말 세 켤레가 담긴 선물 세트를 소개해요.', demo: true },
];

type Product = Pick<Campaign, 'slug' | 'brandId' | 'category' | 'stickerId' | 'title' | 'benefit' | 'summary'> & { prompt: string };

const products: Product[] = [
  {
    slug: 'reqm-qp1000c', brandId: 'reqm', category: 'tech', stickerId: 'st-headphones',
    title: '리큐엠 10,000mAh 미니 보조배터리 QP1000C 체험단',
    benefit: '미니 보조배터리 1개 · 28,500원 상당',
    summary: '작은 가방을 들고 나가는 날에도 보조배터리를 챙기시나요? 평소 쓰는 가방에 리큐엠 미니 보조배터리를 넣고 하루를 보내 보세요. 외출 중 휴대폰을 충전할 때 남은 용량을 숫자로 확인할 수 있어요.',
    prompt: '평소 들고 다니는 물건과 크기를 비교하고, 이동 중 충전할 때 잔량 표시가 얼마나 잘 보였는지 들려주세요.',
  },
  {
    slug: 'reqm-qp2000c', brandId: 'reqm', category: 'tech', stickerId: 'st-camera',
    title: '리큐엠 20,000mAh 대용량 보조배터리 QP2000C 체험단',
    benefit: '대용량 보조배터리 1개 · 36,900원 상당',
    summary: '여행이나 출장처럼 콘센트를 찾기 어려운 날, 20,000mAh 보조배터리가 얼마나 유용할까요? 장시간 외출하는 날에 평소 쓰는 기기를 연결해 보세요.',
    prompt: '어떤 기기를 언제 충전했는지, 사용 전후 표시 잔량이 어떻게 달라졌는지 적어 주세요. 오래 들고 다녔을 때 느낀 무게감도 궁금해요.',
  },
  {
    slug: 'reqm-qpd330', brandId: 'reqm', category: 'tech', stickerId: 'st-keyboard',
    title: '리큐엠 30W GaN 2포트 고속 충전기 QPD330 체험단',
    benefit: '고속 충전기 1개 · 19,900원 상당',
    summary: '휴대폰과 무선 이어폰의 충전 케이블이 서로 다르다면, USB-C와 USB-A 단자가 하나씩 있는 충전기를 사용해 보세요. 책상 위나 여행지에서 평소 쓰는 케이블을 연결해 보는 체험입니다.',
    prompt: '사용한 기기와 케이블을 밝히고, 두 포트의 배치와 콘센트 주변 공간이 사용하기에 어땠는지 적어 주세요.',
  },
  {
    slug: 'pulio-minimax', brandId: 'pulio', category: 'living', stickerId: 'st-notebook',
    title: '풀리오 미니맥스 마사지건과 전용 파우치 체험단',
    benefit: '마사지건과 전용 파우치 · 50,000원 상당',
    summary: '운동 가방에 넣어 다니거나 집에서 꺼내 쓰기 좋은 마사지건을 찾고 계신가요? 풀리오 미니맥스 마사지건을 설명서에 따라 사용하고 전용 파우치에 보관해 보세요.',
    prompt: '손에 쥐었을 때의 느낌, 작동음, 조작 편의성과 파우치 수납에 대해 직접 경험한 내용을 적어 주세요.',
  },
  {
    slug: 'reqm-acone', brandId: 'reqm', category: 'tech', stickerId: 'st-lamp',
    title: '리큐엠 맥큐 2in1 Qi2 무선충전 오브제 ACONE 체험단',
    benefit: '무선충전 오브제 1개 · 77,900원 상당',
    summary: '휴대폰을 충전하는 자리도 취향에 맞게 꾸며 보세요. 리큐엠 맥큐 ACONE을 책상이나 침대 옆에 놓고, 매일 기기를 올리고 꺼낼 때의 사용감을 살펴보는 체험입니다.',
    prompt: '먼저 사용 기종과 케이스의 호환 여부를 확인해 주세요. 어떤 기기를 사용했는지, 거치가 편했는지, 주변 소품과 어떻게 어울렸는지 소개해 주세요.',
  },
  {
    slug: 'granhand-sachet', brandId: 'granhand', category: 'home', stickerId: 'st-perfume',
    title: '그랑핸드 사쉐 2P 선물 세트 체험단',
    benefit: '사쉐 2개 선물 세트 · 47,900원 상당',
    summary: '옷장과 현관, 서로 다른 두 공간에서 사쉐를 사용해 보세요. 포장을 열었을 때의 첫인상부터 며칠 뒤 공간에 남는 향까지, 집들이나 생일 선물을 고르는 분께 도움이 될 이야기를 기다립니다.',
    prompt: '두 사쉐를 각각 어디에 두었는지, 시간에 따라 향의 강도가 어떻게 느껴졌는지 적어 주세요. 선물 포장에 대한 감상도 들려주세요.',
  },
  {
    slug: 'polo-socks', brandId: 'polo', category: 'fashion', stickerId: 'st-shoe',
    title: '폴로 랄프 로렌 남녀 면 혼방 양말 3팩 기프트 세트 체험단',
    benefit: '면 혼방 양말 3팩 · 49,900원 상당',
    summary: '양말 세 켤레로 출근룩과 주말 코디를 바꿔 보세요. 아홉 가지 구성 중 한 세트를 골라 평소 즐겨 신는 신발과 함께 코디해 보세요.',
    prompt: '선택한 세트의 색상과 패턴, 신발에 맞춰 본 조합, 하루 착용 후 느낀 발목 조임과 두께감을 소개해 주세요.',
  },
];

export function productCampaigns() {
  return products.map(({ prompt, ...product }) => ({
    ...product,
    image: `assets/products/${product.slug}.png`,
    kind: 'delivery' as const,
    channels: ['blog', 'instagram'] as Campaign['channels'],
    quota: 5, start: -1, end: 7, stamps: 3,
    conditions: ['블로그 또는 인스타그램 한 곳에 후기 1건 작성'],
    eligibility: ['국내 배송이 가능한 분'],
    mission: [prompt, '제품 제공 사실을 글 첫머리에 밝히고 장단점을 솔직하게 적어 주세요.'],
    notices: ['상품과 가격은 예시입니다. 실제 모집이나 제품 발송은 진행하지 않아요.', '긍정적인 평가나 특정 평점을 요구하지 않아요.'],
  }));
}
