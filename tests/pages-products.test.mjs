import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { readdir } from 'node:fs/promises';

test('Pages only lists seven products and keeps retired demo activity isolated', async () => {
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
  const campaigns = await api.listCampaigns({});
  assert.equal(new Set(campaigns.map(c => c.id)).size, 7);
  assert.equal(campaigns.length, 7);
  const photos = campaigns.filter(c => c.image);
  if (photos.length) {
    assert.equal(photos.length, campaigns.length);
    const files = await readdir('assets/products');
    for (const c of photos) {
      assert.ok(['png', 'jpg', 'jpeg', 'webp'].some(ext => {
        const name = c.slug + '.' + ext;
        return files.includes(name) && c.image === 'assets/products/' + name;
      }), c.slug);
    }
  }
  for (const c of campaigns) {
    assert.ok(c.demo && c.kind === 'delivery' && c.quota === 5);
    assert.deepEqual(c.channels, ['blog', 'instagram']);
    assert.ok(c.mission.length && c.benefit.includes('원 상당'));
  }
  assert.deepEqual((await readdir('experiences')).sort(), ['index.html', ...campaigns.map(c => c.slug)].sort());
  assert.equal((await api.listCampaigns({ q: '리큐엠' })).length, 4);
  await api.login('sample', '탐험가');
  assert.equal(api.snapshot().applications.length, 6);
  assert.deepEqual(JSON.parse(storage.get('stampy.demo.v1')).archived, state.archived);
});
