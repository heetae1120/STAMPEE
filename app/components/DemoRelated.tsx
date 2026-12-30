import { campaignsOf } from '../api/demo';
import { useDemo } from '../api/hooks';
import type { Campaign } from '../api/types';
import { campaignStatus, STATUS_LABEL } from '../data/catalog';
import { newestPosts } from '../data/related';
import { Related, type Guide } from './Related';
import type { ReactNode } from 'react';

// First-party reading material for the example catalog, never attributed to reviewers.
const tips: Record<string,[string,string]> = {
  'polo-socks':['양말 세 켤레, 색과 두께를 비교하는 법','세 켤레를 같은 조명 아래 나란히 두고 색 차이를 살펴보세요. 한 켤레를 신어 발목 높이와 밴드 조임을 기록하고, 평소 신는 신발과 함께 찍으면 두께와 길이가 잘 드러납니다.'],
  'reqm-acone':['무선 충전기, 책상 위 어디가 좋을까?','책상에 놓고 화면을 읽기 편한 각도와 케이블이 닿는 위치를 찾아보세요. 휴대폰과 워치의 기종, 케이스 사용 여부를 먼저 적고, 한 손으로 기기를 뗄 때 받침이 움직이는지도 살펴보세요.'],
  'reqm-qp1000c':['작은 가방에 보조배터리 챙기기','지갑이나 휴대폰 옆에 놓아 크기를 비교해 보세요. 케이블을 연결한 상태로 가방에 넣어 보고, 이동 중 잔량을 확인하기 편한지 기록해 보세요.'],
  'reqm-qp2000c':['외출 전후의 배터리 잔량 기록법','출발 전 보조배터리와 휴대폰의 잔량을 함께 기록하세요. 충전 시간과 사용한 기기를 적고, 귀가 후 남은 용량을 비교하면 하루 사용 패턴을 알 수 있어요.'],
  'reqm-qpd330':['두 포트 충전기 사용 전 확인할 것','케이블 끝이 USB-A인지 USB-C인지 확인하세요. 같은 기기를 단독으로 연결할 때와 다른 기기를 함께 연결할 때 충전 표시가 달라지는지 비교해 보세요.'],
  'granhand-sachet':['옷장과 현관에서 달라지는 향','향을 비교할 때는 공간 크기와 환기 여부를 함께 적어 두세요. 처음 열었을 때와 다음 날, 문을 열자마자 느껴지는 향의 강도를 같은 거리에서 기록해 보세요.'],
  'pulio-minimax':['마사지건 휴대성과 소음 비교하기','전용 파우치에 본체와 부속품을 넣어 보고 가방에서 차지하는 공간을 사진으로 남겨 보세요. 사용 설명서의 주의 사항을 확인하고 같은 장소에서 단계별 작동음을 비교하세요.'],
  'might-pizza':['피자 한 조각을 더 잘 기록하는 법','갓 나온 피자의 전체 모습과 한 조각의 단면을 각각 찍어 보세요. 도우 가장자리와 중앙의 식감, 치즈와 소스의 균형을 따로 기록하면 메뉴의 특징을 구체적으로 설명할 수 있어요.'],
};

export function DemoRelated({campaign:c,places}:{campaign:Campaign;places?:ReactNode}) {
  const {items,guides} = useDemo(s=>{
    const all = campaignsOf(s);
    const same = (x:Campaign) => x.id===c.id || (c.kind===x.kind && (c.kind==='visit'
      ? !!c.venueId && c.venueId===x.venueId : c.brandId===x.brandId && c.benefit===x.benefit));
    const posts = newestPosts(s.reviews.flatMap(r=>{
      if (r.status!=='approved' || !r.showLink) return [];
      const source = all.find(x=>x.id===r.campaignId && same(x));
      return source ? [{url:r.url,title:source.title,image:source.image,submitted:r.submittedAt,channel:r.channel}] : [];
    }));
    const rank = (x:Campaign) => same(x)?0:x.brandId===c.brandId?1:x.category===c.category?2:3;
    const others = all.filter(x=>x.kind===c.kind && x.id!==c.id)
      .sort((a,b)=>rank(a)-rank(b) || Date.parse(b.recruitStart)-Date.parse(a.recruitStart));
    const labels = [c.kind==='visit'?'같은 매장':'같은 제품','같은 브랜드','같은 카테고리','같은 체험 방식'];
    const campaigns = others.slice(0,6).map(x=>({id:x.slug,title:x.title,image:x.image,
      info:x.benefit,reason:labels[rank(x)]+' · '+STATUS_LABEL[campaignStatus(x)]}));
    const guides:Guide[] = [c,...others.filter(x=>rank(x)<3)].flatMap(x=>{
      const tip=tips[x.slug];
      return tip ? [{title:tip[0],text:tip[1],image:x.image}] : [];
    }).slice(0,4);
    return {items:{posts,campaigns},guides};
  });
  return <Related items={items} guides={guides} places={items.campaigns.length ? undefined : places}/>;
}
