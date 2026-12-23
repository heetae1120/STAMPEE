import { pagesMapConfig } from './pages-map-config.mjs';
import { productCampaigns } from '../app/data/pages-products.ts';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';

const base = new URL('/STAMPY/', process.env.PAGES_ORIGIN || 'https://heetae1120.github.io');
const routes = (await readdir('experiences', { withFileTypes: true })).filter(f => f.isDirectory());
assert.deepEqual(routes.map(r => r.name).sort(), [...productCampaigns().map(c => c.slug), 'might-pizza'].sort());
const retired = [
  'basque-cheesecake', 'camera-strap', 'ceramic-mug', 'clear-noodle-soup', 'cloud-cream-two-weeks',
  'cushion-socks', 'dental-clinic-guide', 'earbud-case', 'everyday-cotton-bag', 'green-serum-first-week',
  'haeundae-morning-bread', 'hand-drip-set', 'latte-and-pastry', 'linen-kitchen-towel', 'morning-mist',
  'natural-layered-cut', 'pocket-hand-cream', 'pottery-one-day-class', 'single-flower-vase',
  'strawberry-tart-table', 'wooden-tray',
];
async function verify(path, status, override) {
  const file = path.endsWith('/') ? path + 'index.html' : path;
  const expected = override ?? (status === 200 ? await readFile(file || 'index.html') : null);
  for (let i = 0; i < 18; i++) {
    const url = new URL(path, base);
    url.searchParams.set('check', String(Date.now()));
    const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
    const bytes = Buffer.from(await res.arrayBuffer());
    if (res.status === status && (!expected || bytes.equals(expected))) {
      console.log(status, path || '/', override ? 'matches release config' : expected ? 'matches commit' : 'removed');
      return;
    }
    await delay(5000);
  }
  assert.fail('Unexpected public response for ' + path);
}
if (process.env.NAVER_MAP_CLIENT_ID) {
  await verify('assets/map-config.js', 200, Buffer.from(pagesMapConfig(process.env.NAVER_MAP_CLIENT_ID)));
}
await verify('experiences/', 200);
for (const path of ['', 'assets/app/main.js', 'assets/app/app.css', 'campaigns.html',
  ...routes.map(r => 'experiences/' + r.name + '/')]) await verify(path, 200);
for (const { image } of productCampaigns()) await verify(image, 200);
for (const slug of retired) await verify('experiences/' + slug + '/', 404);
