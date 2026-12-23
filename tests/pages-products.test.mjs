import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { readdir } from 'node:fs/promises';

test('Pages lists seven products and a visit and keeps retired demo activity isolated', async () => {
  const out = await build({ entryPoints: ['app/api/demo.ts'], bundle: true, write: false, format: 'esm',
    define: { __STAMPY_PAGES__: 'true', __HOSTED__: 'false' } });
  const old = { v: 1, seq: 3, users: [], stock: {}, campaignEdits: { 'cmp-01': { title: 'retired' } },
    applications: [{ campaignId: 'cmp-01' }], reviews: [{ campaignId: 'cmp-01' }], ledger: [],
    userStickers: [], redemptions: [], adminActions: [] };
  const storage = new Map([['stampy.demo.v1', JSON.stringify(old)]]);
  globalThis.localStorage = { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) };
  const api = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  const state = api.snapshot();
  assert.deepEqual(state.archived, { applications: old.applications, reviews: old.reviews });
  assert.equal(state.applications.length + state.reviews.length, 0);
  const all = await api.listCampaigns({});
  assert.equal(all.length, 8);
  const campaigns = all.filter(c => c.kind === 'delivery');
  const visit = all.find(c => c.kind === 'visit');
  assert.equal(visit.slug, 'might-pizza');
  assert.equal(visit.quota, 20);
  assert.equal(visit.recruitStart, '2026-12-23T23:59:00+09:00');
  assert.equal(visit.recruitEnd, '2026-12-29T23:59:00+09:00');
  const query = { demo: true, status: 'all', category: 'restaurant', region: '서울' };
  const result = api.mapExperiences(state, { ...query, q: '은평구' }).items;
  assert.equal(result.length, 1);
  assert.equal(result[0].venue.name, '마이트피자');
  assert.equal(result[0].campaigns[0].id, visit.id);
  assert.equal(api.isPublicVenue(result[0].venue), false);
  assert.equal(api.mapExperiences(state, {}).items.length, 0);
  assert.equal(result[0].venue.address, '서울 은평구 증산로21길 8-5 1층');
  assert.equal(result[0].venue.roadAddress, '서울 은평구 증산로21길 8-5');
  assert.equal(result[0].venue.representativeImage, visit.image);
  const near = api.mapExperiences(state, { ...query, region: 'near', near: {lat:37.5960897,lng:126.9138359} });
  assert.equal(near.items[0].distanceKm, 0);
  assert.equal(api.mapExperiences(state, { ...query, bounds: [37.616,126.926,37.618,126.928] }).items.length, 0);
  assert.equal(api.mapExperiences(state, { ...query, bounds: [37,126,38,127] }).items.length, 1);
  assert.equal(api.mapExperiences(state, { ...query, category: 'cafe' }).items.length, 0);
  assert.equal(new Set(campaigns.map(c => c.id)).size, 7);
  assert.equal(campaigns.length, 7);
  const files = await readdir('assets/products');
  assert.deepEqual(files.sort(), campaigns.map(c => c.slug + '.png').sort());
  for (const c of campaigns) assert.equal(c.image, 'assets/products/' + c.slug + '.png');
  for (const c of campaigns) {
    assert.ok(c.demo && c.kind === 'delivery' && c.quota === 5);
    assert.deepEqual(c.channels, ['blog', 'instagram']);
    assert.ok(c.mission.length && c.benefit.includes('원 상당'));
  }
  assert.deepEqual((await readdir('experiences')).sort(), ['index.html', ...all.map(c => c.slug)].sort());
  assert.equal((await api.listCampaigns({ q: '리큐엠' })).length, 4);
  await api.login('sample', '탐험가');
  assert.equal(api.snapshot().applications.length, 6);
  assert.deepEqual(JSON.parse(storage.get('stampy.demo.v1')).archived, state.archived);
});

test('Seoul sample pins use unique locations and optional dated visitor totals grouped by district', async () => {
  const { default: places } = await import('../app/data/seoul-samples.json', { with: { type: 'json' } });
  assert.equal(new Set(places.map(p => p.placeId ?? p.name)).size, places.length);
  assert.equal(new Set(places.map(p => [p.lat,p.lng].join(','))).size, places.length);
  assert.equal(new Set(places.map(p => p.district)).size, 25);
  const groups = new Map();
  for (const p of places) {
    if (p.reviews !== undefined || p.month !== undefined) {
      assert.ok(Number.isInteger(p.reviews) && p.reviews >= 5000);
      assert.match(p.month, /^20\d\d-(0[1-9]|1[012])$/);
    }
    assert.ok(p.lat > 37.42 && p.lat < 37.71 && p.lng > 126.75 && p.lng < 127.19);
    assert.ok(p.address.startsWith('서울 ' + p.district + ' '), p.address);
    if (p.placeId) assert.match(p.placeId, /^\d+$/);
    assert.ok(['cafe','restaurant'].includes(p.category));
    const key = p.district + p.category;
    groups.set(key, (groups.get(key) ?? 0) + 1);
    assert.ok(groups.get(key) <= 5);
  }
});

test('The default Pages map combines Might Pizza and location examples without making them campaigns', async () => {
  const out = await build({ stdin: { contents: `
    export { snapshot, mapExperiences } from './app/api/demo';
    export { examples, districts } from './app/data/seoul-map';
  `, resolveDir: process.cwd() }, bundle: true, write: false, format: 'esm',
    define: { __STAMPY_PAGES__: 'true', __HOSTED__: 'false' } });
  const { snapshot, mapExperiences, examples, districts } = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  const state = snapshot();
  const query = opts => mapExperiences(state, { demo: true, status: 'all', examples, ...opts }).items;
  assert.equal(districts.length, 25);
  assert.equal(query().length, 250);
  assert.ok(examples.every(it => it.venue.demo && !it.venue.mapApproved && !it.venue.isVerified && !it.campaigns.length));
  for (const district of districts) {
    assert.equal(query({ district, category: 'restaurant' }).length, 5, district);
    assert.equal(query({ district, category: 'cafe' }).length, 5, district);
    assert.equal(query({ district, q: '스타벅스' }).length, 1, district);
  }
  assert.equal(query({ reviewedOnly: true }).length, 56);
  assert.ok(query({ reviewedOnly: true }).every(it => it.example.reviews >= 5000));
  assert.equal(query({ q: '마이트피자' })[0].campaigns[0].slug, 'might-pizza');
  assert.equal(query({ q: '카페새시로' }).length, 1);
  assert.ok(query({ status: 'open' }).every(it => !it.example));
  assert.equal(query({ demo: false }).length, 0);
  assert.equal(query({ region: 'near', near: {lat:37.5960897,lng:126.9138359}, bounds: [37.59608,126.91383,37.59610,126.91385] }).length, 1);
});

test('Every Pages sample has one 20-person preview, a distinct reload URL and an adaptive pin', async () => {
  const out = await build({ stdin: { contents: `
    export { visitPin } from './app/components/map/NaverExperienceMap';
    export { examples, visitUrl } from './app/data/seoul-map';
  `, resolveDir: process.cwd() }, bundle: true, write: false, format: 'esm',
    define: { __STAMPY_PAGES__: 'true', __HOSTED__: 'false' } });
  const { examples, visitUrl, visitPin } = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  const urls = new Set();
  const files = await readdir('assets/venues/marks');
  let branded = 0;
  for (const item of examples) {
    const { venue } = item;
    const query = new URLSearchParams({ district: venue.region.sigungu, view: 'map' });
    const url = visitUrl(query, venue.name);
    urls.add(url);
    const parsed = new URL(url, 'https://example.test').searchParams;
    assert.equal(parsed.get('visit'), venue.name);
    assert.equal(visitUrl(parsed), '/experiences/?' + query.toString());
    assert.equal(item.example.quota, 20);
    assert.equal(item.campaigns.length, 0);
    const pins = [10, 12, 14, 16].map(z => visitPin(item, z, false, true));
    assert.deepEqual(pins.map(p => p.width), [36, 56, 120, 156]);
    assert.ok(pins.every(p => p.html.includes('20명') && !p.html.includes('xmap-cluster')));
    if (venue.representativeImage) {
      branded++;
      assert.ok(files.includes(venue.representativeImage.split('/').pop()));
      assert.ok(pins.every(p => p.html.includes(venue.representativeImage)));
    }
  }
  assert.equal(branded, 30);
  assert.equal(urls.size, 249);
  const unsafe = { ...examples[0], venue: { ...examples[0].venue, name: 'a"><script>alert(1)</script>' } };
  assert.ok(!visitPin(unsafe, 16, true, true).html.includes('<script>'));
});

test('The Pages list shares all map previews and keeps date filters and applications separate', async () => {
  const out = await build({ stdin: { contents: `
    export { CAMPAIGNS } from './app/data/catalog';
    export { catalogEntries, districts, examples, visitUrl } from './app/data/seoul-map';
  `, resolveDir: process.cwd() }, bundle: true, write: false, format: 'esm',
    define: { __STAMPY_PAGES__: 'true', __HOSTED__: 'false' } });
  const { CAMPAIGNS, districts, examples, catalogEntries, visitUrl } = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  const list = (kind, filters = {}) => catalogEntries(CAMPAIGNS, { kind, category: 'all', status: 'all', district: '', ...filters });
  assert.equal(list('all').length, 257);
  assert.equal(list('delivery').length, 7);
  const visits = list('visit');
  assert.equal(visits.length, 250);
  assert.deepEqual(visits.filter(it => it.example), examples);
  assert.equal(visits.filter(it => it.slug === 'might-pizza').length, 1);
  for (const district of districts) assert.equal(list('visit', {district}).length, 10, district);
  for (const status of ['open','closed','upcoming']) assert.ok(!list('all', {status}).some(it => it.example));
  assert.ok(!list('all', {category:'tech'}).some(it => it.example));
  const query = new URLSearchParams('kind=visit&page=9');
  const next = new URL(visitUrl(query, '쭈꾸미&삼겹살', 'list'), 'https://example.test').searchParams;
  assert.equal(next.get('visit'), '쭈꾸미&삼겹살');
  assert.equal(visitUrl(next, undefined, 'list'), '/experiences/?kind=visit&page=9&view=list');
});
