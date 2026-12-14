import a_hero from './web/a-hero.webp';
import a_sea from './web/a-sea.webp';
import a_islands from './web/a-islands.webp';
import a_souvenirs from './web/a-souvenirs.webp';
import b_hero from './web/b-hero.webp';
import b_sea from './web/b-sea.webp';
import b_islands from './web/b-islands.webp';
import b_souvenirs from './web/b-souvenirs.webp';
import c_hero from './web/c-hero.webp';
import c_sea from './web/c-sea.webp';
import c_islands from './web/c-islands.webp';
import c_souvenirs from './web/c-souvenirs.webp';
import cafe from '../../assets/hero-03/cafe.jpg';
import skincare from '../../assets/hero-03/skincare.jpg';
import dinner from '../../assets/hero-03/food.jpg';
import glass from '../../assets/review-tree/review-20.webp';
import bag from '../../assets/review-tree/review-16.webp';
import coffee from '../../assets/review-tree/review-17.webp';
import keys from '../../assets/review-tree/review-12.webp';

export const directions = {
  a: {
    title:'Premium Paper Adventure', label:'페이퍼', medium:'종이 지도에서 솟아난 산과 등대 앞에 선 스탬피',
    first:'경험을 모으는', second:'가장 즐거운 모험',
    hero:a_hero, sea:a_sea, islands:a_islands, souvenirs:a_souvenirs,
  },
  b: {
    title:'Collectible Miniature World', label:'미니어처', medium:'케이블카가 오가는 미니어처 부두 위 스탬피와 노란 수상 비행기',
    first:'내 취향을 담은', second:'작은 섬으로',
    hero:b_hero, sea:b_sea, islands:b_islands, souvenirs:b_souvenirs,
  },
  c: {
    title:'Illustrated Treasure Atlas', label:'아틀라스', medium:'석양 속 해안 산맥을 배경으로 돛단배를 탄 스탬피의 인쇄 삽화',
    first:'취향을 찾아', second:'떠나는 항해',
    hero:c_hero, sea:c_sea, islands:c_islands, souvenirs:c_souvenirs,
  }
};

export const islands = [
  ['뷰티의 섬', '장미 향수', '향수와 스킨케어를 내 피부에 맞춰 써보는 섬'],
  ['맛있는 마을', '카페 한 접시', '골목의 작은 카페와 식당을 찾아가는 마을'],
  ['라이프스타일 숲', '노란 텐트', '취미와 일상에 쓸 도구를 발견하는 숲'],
  ['홈데코 정원', '몬스테라', '계절마다 집 안의 풍경을 바꿔 보는 정원'],
  ['패션 거리', '핑크 백', '나만의 옷차림을 완성하는 소품이 모인 거리'],
  ['테크 항구', '파란 카메라', '작은 기기와 새로운 액세서리가 정박하는 항구'],
];

// Fictional examples. Only the repository's pre-existing photography is used here.
export const visits = [
  [1,cafe,'햇살 가득한 오후의 커피와 크루아상','서울 성수','음료 두 잔과 크루아상','방문형'],
  [0,skincare,'피부에 쉬는 시간을 주는 진정 케어','스킨케어','수분 크림과 진정 세럼','배송형'],
  [3,glass,'꽃 한 송이를 위한 작은 유리 화병','인테리어','투명 미니 화병','배송형'],
  [4,bag,'매일 들고 싶은 내추럴 캔버스 백','가방','코튼 숄더백','배송형'],
  [2,coffee,'아침을 여는 핸드 드립 클래스','서울 연남','드립 수업 참여권','방문형'],
  [5,keys,'내 열쇠를 찾는 스마트 태그 체험','모바일 액세서리','분실 방지 태그용 키링','배송형'],
  [1,dinner,'불향을 입힌 한식 한 상','서울 망원','저녁 식사권','방문형']
].map(([id,photo,title,area,benefit,kind])=>({id,photo,title,area,benefit,kind}));

export const rewards = [
  ['아메리카노 한 잔',cafe,3], ['미니 유리 화병',glass,5], ['캔버스 숄더백',bag,6]
];
