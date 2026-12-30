// Builds the STAMPEE app and writes an HTML shell for every route so GitHub Pages can serve
// deep links and refreshes (plus 404.html as the fallback for unknown paths).
//   node scripts/build-app.mjs
import { pagesBase } from './pages-path.mjs';
import { journeyTarget } from '../server/journey.mjs';
import { createHash } from 'node:crypto';
import { build } from 'esbuild';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import sharp from 'sharp';
const hosted = process.argv.includes('--production');
const local = process.argv.includes('--phase02');
const catalog = process.argv.includes('--catalog');
// The editorial preview is exclusive to the develop branch's static catalogue.
const editorial = catalog && process.env.RENDER_GIT_BRANCH === 'develop';
if (catalog && (hosted || local)) throw Error('Select exactly one build mode');
const BASE = catalog ? '/' : hosted ? '/' : local ? (process.env.BASE ?? '/STAMPY/') : pagesBase;
const OUT = 'assets/app';
const lab = process.argv.find(a => a.startsWith('--journey='))?.slice('--journey='.length);
const target = catalog ? '.stampy-local/catalog' : hosted ? (lab ? journeyTarget(lab).dir + '/web' : 'dist') : local ? '.stampy-local/web' : '.';
const outputDir = join(target, OUT);
rmSync(outputDir, { recursive: true, force: true });

const catalogFlags = { __STAMPY_PAGES__: String(!local && !hosted && !process.argv.includes('--membership')), __HOSTED__: String(hosted) };
const result = await build({
  entryPoints: { main: hosted ? 'app/hosted.ts' : 'app/main.tsx', app: editorial ? 'app/styles/edition.css' : 'app/styles/app.css' },
  outdir: outputDir,
  bundle: true,
  splitting: true,
  format: 'esm',
  minify: true,
  target: ['es2020'],
  jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"', __STAMPY_PHASE02__: String(local || hosted), __STAMPEE_EDITORIAL__: String(editorial), ...catalogFlags },
  legalComments: 'linked',
  chunkNames: 'chunks/[name]-[hash]',
  loader: { '.woff2': 'file', '.webp': 'file', '.svg': 'file' },
  metafile: true,
});

if (editorial) {
  const media = Object.entries(result.metafile.outputs).filter(([path,o]) =>
    path.endsWith('.webp') && o.bytes > 0 && Object.keys(o.inputs).some(f => f.startsWith('app/art/edition/')));
  if (!media.length || !readFileSync(join(outputDir, 'app.css'), 'utf8').includes('.ed-header')) {
    throw Error('Development home preview is missing its styles or photos');
  }
  console.log('Development home preview built with ' + media.length + ' media outputs.');
}
// Route list for static shells. Dynamic slugs come from the demo catalog.
const routesBundle = await build({
  entryPoints: ['app/data/catalog.ts'], define: catalogFlags, bundle: true, write: false, format: 'esm', platform: 'node',
});
const mod = await import('data:text/javascript;base64,' + Buffer.from(routesBundle.outputFiles[0].text).toString('base64'));
const pages = [
  ['', 'STAMPEE 스탬피 | 리뷰하고 스탬프 모으는 체험단'],
  ['about', 'STAMPEE 소개'], ['how-it-works', '이용 방법'], ['explore', '보물지도 탐험'],
  ['experiences', '체험단 모집'], ['rewards', '리워드샵'], ['brands', '브랜드 제휴'], ['faq', 'FAQ'], ['policies', '약관 및 운영 정책'],
  ['login', '탐험 시작하기'], ['my', '마이페이지'], ['my/profile', '프로필'], ['my/stickerbook', '나의 스티커북'],
  ['my/stamps', '스탬프 내역'], ['my/experiences', '체험단 활동'], ['my/reviews', '리뷰 미션'],
  ['my/redemptions', '교환 신청 내역'], ['admin', '운영 대시보드'],
  ...mod.CAMPAIGNS.map(c => ['experiences/' + c.slug, c.title]),
  ...mod.REWARDS.map(r => ['rewards/' + r.slug, r.name]),
];

// Refresh cached entry points when the Pages campaign catalog changes.
const version = local || hosted ? '' : '?v=' + createHash('sha256')
  .update(readFileSync(join(outputDir, 'main.js'))).update(readFileSync(join(outputDir, 'app.css')))
  .digest('hex').slice(0, 12);
const shell = (title, description) => `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="robots" content="noindex,nofollow">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<base href="${BASE}">${catalog ? '<meta name="stampee-catalog" content="yes">' : ''}
<title>${title.includes('STAMPEE') ? title : title + ' | STAMPEE 스탬피'}</title>
<meta name="description" content="${description}">
<meta name="theme-color" content="#F7F7F5">
<link rel="icon" href="assets/app/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="assets/fonts/pretendard.css">
<link rel="stylesheet" href="${OUT}/app.css${version}">
<script type="module" src="${OUT}/main.js${version}"></script>
</head>
<body>
<div id="root" aria-busy="true"><noscript><div style="max-width:560px;margin:60px auto;padding:24px;font-family:sans-serif;line-height:1.6"><h1>STAMPEE 스탬피</h1><p>브랜드 체험단에 참여하고, 리뷰 미션을 완료해 스탬프와 스티커를 모으고, 모은 스탬프를 브랜드 상품으로 교환하는 서비스예요. 이 사이트는 자바스크립트가 필요해요.</p></div></noscript></div>
</body>
</html>
`;
const description = '새로운 브랜드를 발견하고, 직접 경험한 이야기를 남겨보세요. 차곡차곡 모은 스탬프가 진짜 선물이 됩니다.';
for (const [path, title] of hosted ? pages.slice(0,1) : pages) {
  const file = join(target, path, 'index.html');
  mkdirSync(dirname(file) || '.', { recursive: true });
  writeFileSync(file, shell(title, description));
}
writeFileSync(join(target, '404.html'), shell('페이지를 찾을 수 없어요', description));
for (const font of ['archivoblack', 'gasoekone']) {
  writeFileSync(join(outputDir, 'LICENSE-' + font + '.txt'), readFileSync('app/art/fonts/' + font + '.txt'));
}
writeFileSync(join(outputDir, 'favicon.svg'), readFileSync('app/art/favicon.svg'));
if(hosted){
  const mascot=readFileSync('app/art/favicon.svg','utf8').replace('<svg ','<svg x="360" y="75" width="480" height="480" ');
  for(const variant of ['share','stamp']){
    const svg=`<svg width="1200" height="630" xmlns="http://www.w3.org/2000/svg"><rect width="1200" height="630" fill="#F7F7F5"/>
      <circle cx="600" cy="315" r="284" fill="#FF84BA" stroke="#143EFF" stroke-width="8" stroke-dasharray="14 12"/>
      ${variant==='stamp'?mascot.replaceAll('#D94F4B','#143EFF').replaceAll('#B73E3A','#0929BE'):mascot}</svg>`;
    await sharp(Buffer.from(svg)).png().toFile(join(outputDir,variant+'.png'));
  }
}

const bytes = Object.entries(result.metafile.outputs).filter(([f]) => f.endsWith('.js')).map(([f, o]) => [f, o.bytes]);
const main = bytes.find(([f]) => f.endsWith('main.js'));
console.log(`Built app: main ${Math.round(main[1] / 1024)} KiB, ${bytes.length} JS files, ${(hosted?1:pages.length)} route shells + 404.html (base ${BASE}).`);
