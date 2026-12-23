import { loadNaverMaps } from './naverSdk';

export type StorePoint = { latitude: number; longitude: number; roadAddress: string };

// Keep floor/unit information for the visit, but search only the building.
export function buildingAddress(address: string) {
  return address.trim().replace(/\s+/g, ' ').replace(/((?:로|길|대로)\s+\d+(?:-\d+)?)(?=[ ,(]|$).*$/, '$1');
}

export function matchingPoints(query: string, rows: {roadAddress:string; x:string; y:string}[]) {
  const normalize = (s: string) => buildingAddress(s).replace(/^(서울|부산|대구|인천|광주|대전|울산|세종|제주|강원)(?:특별시|광역시|특별자치시|특별자치도) /, '$1 ')
    .replace(/^(경기|강원)도 /, '$1 ').replace(/^전북특별자치도 /,'전북 ').replace(/^(경|충|전)상?(?:청|라)?([남북])도 /,'$1$2 ');
  return rows.flatMap(row => {
    const latitude = Number(row.y), longitude = Number(row.x);
    if (!(latitude >= 33 && latitude <= 38.7 && longitude >= 124.5 && longitude <= 131.9)
      || !row.roadAddress || !(' ' + normalize(row.roadAddress)).endsWith(' ' + normalize(query))) return [];
    return [{ latitude, longitude, roadAddress: row.roadAddress }];
  });
}

export async function findStore(address: string): Promise<StorePoint> {
  const query = buildingAddress(address);
  if (!/(?:로|길)\s+\d+(?:-\d+)?$/.test(query)) throw Error('도로명과 건물 번호를 입력해 주세요.');
  const { Service } = await loadNaverMaps();
  if (!Service?.geocode) throw Error('네이버 지도 주소 검색을 불러오지 못했어요.');
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error('주소 검색 시간이 초과됐어요.')), 10000);
    Service.geocode({ query }, (status: number, response: {v2?:{addresses: Parameters<typeof matchingPoints>[1]}}) => {
      clearTimeout(timer);
      if (status !== Service.Status.OK || !response?.v2?.addresses) {
        reject(Error('네이버 지도에서 주소를 조회할 수 없어요. (' + status + ')'));
        return;
      }
      const matches = matchingPoints(query, response.v2.addresses);
      if (matches.length !== 1) reject(Error('일치하는 건물을 찾지 못했어요. 시·군·구와 건물 번호를 확인해 주세요.'));
      else resolve(matches[0]);
    });
  });
}
