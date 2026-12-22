import { isolated } from './postgres.mjs';
import assert from 'node:assert/strict';
import { openDatabase, seed } from '../../server/db.mjs';
import { createAppServer } from '../../server/http.mjs';

// Starts an isolated in-memory server with a controllable clock and returns request helpers bound to named
// cookie jars. `base` fixes the clock origin so period tests can use known KST dates.
export async function start(t, { base = Date.now(), database } = {}) {
  const db = database ?? (process.env.STAMPY_TEST_PG==='1'?await isolated(t):await openDatabase('memory://'));
  const errors = [];
  const at = h => new Date(base + h * 3600000).toISOString();
  const clock = { now: new Date(at(0)) };
  const server = createAppServer(db, { mode: 'test', clock: () => clock.now, reportError: e => errors.push(e.message) });
  t.after(async () => { if (server.listening) await new Promise(resolve => server.close(resolve)); if(!db.native) await db.close(); });
  await seed(db);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const cookies = new Map();
  async function raw(who, path, body, method = body === undefined ? 'GET' : 'POST') {
    const send = () => fetch(origin + '/api/v1' + path, { method, headers: {
      ...(cookies.has(who) ? { cookie: cookies.get(who) } : {}), ...(body === undefined ? {} : { origin, 'content-type': 'application/json' }),
    }, body: body === undefined ? undefined : JSON.stringify(body) });
    // A kept-alive socket the server closed after a long idle gap (bulk data set-up) resets once; a GET is safe to resend.
    const response = await send().catch(e => method === 'GET' && e.cause?.code === 'ECONNRESET' ? send() : Promise.reject(e));
    const type = response.headers.get('content-type') || '';
    const bytes = Buffer.from(await response.arrayBuffer());
    const text = type.startsWith('application/pdf') ? '' : bytes.toString('utf8');
    const json = type.startsWith('application/json') ? JSON.parse(text) : { data: type.startsWith('application/pdf') ? bytes : text };
    if (response.headers.has('set-cookie')) cookies.set(who, response.headers.get('set-cookie').split(';')[0]);
    return { status: response.status, text, bytes, headers: response.headers, data: json.data ?? json.error };
  }
  async function request(who, path, body, status = 200, method = body === undefined ? 'GET' : 'POST') {
    const result = await raw(who, path, body, method);
    assert.equal(result.status, status, method + ' ' + path + ' ' + result.text.slice(0, 400) + ' ' + errors.join(' '));
    return result.data;
  }
  const login = async map => { for (const [who, id] of Object.entries(map)) await request(who, '/dev/session', { id }); };
  const draft = draftFor(at);
  return { db, raw, request, login, at, clock, errors, draft, origin };
}

// Runs one campaign through the real APIs:
//  rookie: selected, visit completed, review submitted → changes → resubmitted with 2 URLs → approved (on time)
//  active: selected, visit not completed
//  excellent: applied, then cancelled
// Returns the campaign, applications and review. Hand-computed KPI expectations live in tests/phase07.test.mjs.
export async function standardCampaign(ctx, over = {}, shift = 0) {
  const { request, clock, draft } = ctx;
  const at = h => ctx.at(h + shift);
  const dates = { recruit_start: at(1), recruit_end: at(6), announce_at: at(7), experience_start: at(8), experience_end: at(14), review_due: at(48) };
  const move = (c, state) => request('ops', '/manage/campaigns/' + c.id + '/state', { state, version: c.version, reason: 'Phase 07 시나리오',
    checks:{benefit:true,eligibility:true,dates:true,mission:true,disclosure:true,compensation:true,industry:true,misleading:true,reuse:true} });
  let c = await request(ctx.purchase?'brand':'ops', ctx.purchase?'/business/campaigns':'/manage/campaigns', draft({ quota: 3, ...ctx.location, ...dates, ...over }));
  for (const s of ['pending', 'approved', 'scheduled']) { if(s==='scheduled'&&ctx.purchase)await ctx.purchase(c); c = await move(c, s); }
  clock.now = new Date(at(2));
  const apply = (who, channel) => request(who, '/campaigns/' + c.id + '/applications', { agree: true, channel,
    channelUrl: 'https://' + channel + '.example.test/' + who, message: '신청', plan: '계획', availability: '주말' });
  const a = { rookie: await apply('rookie', 'blog'), active: await apply('active', 'instagram'), excellent: await apply('excellent', 'blog') };
  clock.now = new Date(at(3));
  await request('excellent', '/me/applications/' + a.excellent.id + '/cancel', {});
  clock.now = new Date(at(6.5));
  c = (await request('ops', '/manage/campaigns/' + c.id)).campaign;
  c = await move(c, 'selecting');
  await request('ops', '/manage/campaigns/' + c.id + '/selection', { ids: [a.rookie.id, a.active.id], status: 'selected', reason: '선정' });
  c = await move(c, 'experiencing');
  clock.now = new Date(at(9));
  await request('ops', '/manage/applications/' + a.rookie.id + '/experience', { action: 'scheduled', scheduledAt: at(10), reason: '일정' });
  clock.now = new Date(at(10));
  await request('ops', '/manage/applications/' + a.rookie.id + '/experience', { action: 'completed', reason: '방문 완료' });
  clock.now = new Date(at(20));
  const body = { channel: 'blog', url: 'https://blog.example.test/post', additional: [], message: '', missions: [0], disclosed: true, experienced: true };
  const review = await request('rookie', '/me/applications/' + a.rookie.id + '/review', body);
  clock.now = new Date(at(22));
  await request('ops', '/admin/reviews/' + review.id + '/decision', { decision: 'changes', revision: 1, reason: '사진 보완', experienced: true, mission: true, disclosed: true });
  clock.now = new Date(at(30));
  await request('rookie', '/me/applications/' + a.rookie.id + '/review', { ...body, additional: ['https://blog.example.test/post-2'] });
  clock.now = new Date(at(31));
  await request('ops', '/admin/reviews/' + review.id + '/decision', { decision: 'approved', revision: 2, experienced: true, mission: true, disclosed: true });
  return { campaign: c, applications: a, review };
}

export function draftFor(at) {
  const draft = (over = {}) => ({ organization_id: 'active-shop', title: 'Phase 07 분석 테스트', kind: 'visit', brand: '가상 브랜드', venue: '가상 매장', region: '서울',
    category: 'cafe', quota: 2, channels: ['blog', 'instagram'], sticker_id: 'st-cup', stamps: 3, image: '', gallery: [], offer: '테스트 메뉴', benefit: '테스트 체험',
    eligibility: [], conditions: [], mission: ['체험 과정 설명'], keywords: [], notices: [], recruit_start: at(1), recruit_end: at(6),
    announce_at: at(7), experience_start: at(8), experience_end: at(14), review_due: at(48),
    visit: { address: '가상 주소', latitude: 37.51, longitude: 127.03, naverUrl: '', hours: '11:00~18:00', reservation: true, companions: 1,
      excludedDays: [], menu: '테스트 메뉴', extraCost: '없음' }, ...over });
  return draft;
}
