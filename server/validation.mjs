export class HttpError extends Error {
  constructor(status, code, message, fields = {}) {
    super(message);
    Object.assign(this, { status, code, fields });
  }
}
export function requireThat(condition, message, status = 409, code = 'INVALID_STATE') {
  if (!condition) throw new HttpError(status, code, message);
}
export const invalid = (field, message = '입력값을 확인해 주세요.') => {
  throw new HttpError(422, 'VALIDATION', message, { [field]: message });
};
export function text(value, field, max = 500, required = true) {
  if (value == null && !required) return '';
  if (typeof value !== 'string' || value.trim().length > max || required && !value.trim()) invalid(field);
  return value.trim();
}
export function integer(value, field, min, max) {
  if (!Number.isSafeInteger(value) || value < min || value > max) invalid(field);
  return value;
}
export function choice(value, field, choices) {
  if (!choices.includes(value)) invalid(field);
  return value;
}
export function yes(value, field) {
  if (typeof value !== 'boolean') invalid(field);
  return value;
}
export function list(value, field, check, max = 20) {
  if (!Array.isArray(value) || value.length > max) invalid(field);
  return [...new Set(value.map(item => check(item, field)))];
}
export function date(value, field) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/.test(value) ||
      !Number.isFinite(Date.parse(value))) invalid(field, '시간대가 포함된 일시를 입력해 주세요.');
  return new Date(value).toISOString();
}
export function https(value, field, optional = false) {
  const raw = text(value, field, 1500, !optional);
  if (!raw) return raw;
  let parsed;
  try { parsed = new URL(raw); } catch { invalid(field); }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password) invalid(field, 'HTTPS 주소를 입력해 주세요.');
  return parsed.href;
}
export function uuid(value, field = 'id') {
  if (typeof value !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) invalid(field);
  return value;
}
export const channels = ['blog','instagram','youtube','shortform'];
const categories = ['restaurant','cafe','beauty','culture','experience','offline','living','home','electronics','food','fashion','other'];
export const dates = ['recruit_start','recruit_end','announce_at','experience_start','experience_end','review_due'];

export function validateStorePoint(latitude, longitude) {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) ||
      latitude < 33 || latitude > 38.7 || longitude < 124.5 || longitude > 131.9)
    invalid('coordinates','국내 매장 주소에 해당하는 위도와 경도를 확인해 주세요.');
}
function visitFields(b) {
  if (!b || typeof b !== 'object') invalid('visit');
  const lat = b.latitude, lng = b.longitude;
  validateStorePoint(lat, lng);
  return {
    address: text(b.address,'address',300), latitude: lat, longitude: lng,
    naverUrl: https(b.naverUrl,'naverUrl',true), hours: text(b.hours,'hours',150),
    reservation: yes(b.reservation,'reservation'), companions: integer(b.companions,'companions',0,20),
    excludedDays: list(b.excludedDays,'excludedDays', (day,field) => integer(day,field,0,6),7),
    menu: text(b.menu,'menu',500), extraCost: text(b.extraCost,'extraCost',200),
  };
}
function deliveryFields(b) {
  if (!b || typeof b !== 'object') invalid('delivery');
  return { options: list(b.options,'options',text), method: text(b.method,'method',120),
    expectedAt: date(b.expectedAt,'expectedAt'), feePayer: choice(b.feePayer,'feePayer',['brand','reviewer']) };
}
const prohibitedReviewDemand=/(긍정적(?:인)?\s*(?:리뷰|후기)|높은\s*(?:평점|별점)|별점\s*5\s*점|5\s*점\s*(?:필수|작성|부여|이상)|추천\s*표현\s*(?:필수|강제)|좋은\s*(?:리뷰|후기)\s*(?:필수|작성)|무조건\s*추천|추천\s*(문구|멘트)\s*(필수|강제)|(?:검색|상위|노출|순위|모집|매출).{0,12}보장|(?:구글\s*지도|구글맵|플레이스)\s*(평점|리뷰)\s*(작성|필수))/i;
export function campaignInput(b) {
  const kind = choice(b.kind,'kind',['visit','delivery','editorial']);
  const timings = dates.map(key => date(b[key],key));
  if (timings.some((time,i) => i > 0 && (time < timings[i-1] || i === 1 && time === timings[0]))) invalid('recruit_end','모집, 발표, 체험, 리뷰의 일정 순서를 확인해 주세요.');
  const allowed = list(b.channels,'channels', (item,field)=>choice(item,field,channels),4);
  if (!allowed.length) invalid('channels');
  const premierChannel = b.premierChannel === undefined || b.premierChannel === ''
    ? null : choice(b.premierChannel,'premierChannel',['blog','instagram','youtube']);
  if (premierChannel && !allowed.includes(premierChannel))
    invalid('premierChannel','프리미어 자격과 모집 채널이 일치해야 해요.');
  const details = {
    ...(premierChannel ? {premierChannel} : {}),
    brand: text(b.brand,'brand',100), offering:text(b.offering,'offering',500,false), venue: text(b.venue,'venue',100,kind === 'visit'),
    image: https(b.image,'image',true), gallery: list(b.gallery,'gallery',https,8),
    offer: text(b.offer,'offer',1500), benefit: text(b.benefit,'benefit',1500),
    eligibility: list(b.eligibility,'eligibility',text), conditions: list(b.conditions,'conditions',text),
    mission: list(b.mission,'mission',text), keywords: list(b.keywords,'keywords',text), notices: list(b.notices,'notices',text),
    region: text(b.region,'region',80,kind === 'visit'),
    ...(kind === 'visit' ? {visit:visitFields(b.visit)} : {}),
    ...(kind === 'delivery' ? {delivery:deliveryFields(b.delivery)} : {}),
  };
  if ([b.title,details.offer,details.benefit,details.offering,...details.mission,...details.keywords,...details.conditions,...details.notices,...details.eligibility].some(value=>prohibitedReviewDemand.test(value)))
    invalid('mission','긍정적인 리뷰, 높은 평점 또는 추천 표현을 요구할 수 없어요.');
  if (!details.mission.length) invalid('mission','미션을 한 가지 이상 입력해 주세요.');
  return { title: text(b.title,'title',120), kind, category: choice(b.category,'category',categories),
    quota: integer(b.quota,'quota',1,500), stamps: integer(b.stamps,'stamps',0,10000),
    sticker: text(b.sticker_id,'sticker_id',80), allowed, timings, details };
}
