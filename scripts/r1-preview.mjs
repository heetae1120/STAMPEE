// Build an isolated preview without touching tracked Pages files, hosted code or server settings.
import {execFileSync as run} from 'node:child_process';
import {writeFileSync, cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync} from 'node:fs';
import {join,resolve} from 'node:path';

const pages = 'a62e550f3d0422519b6303d3f5be8fe6c073f55e';
const base = 'fb362487a9806f745faa2d068bd63e280700ee7a';
const before = process.argv.includes('--before');
const classic = process.argv.includes('--membership');
const root = resolve('.stampy-local','r1-'+(before?'before':'after')+(classic?'-membership':''));
mkdirSync(root,{recursive:true});
const stage = mkdtempSync(join(root,'source-'));
const copy = (from,to) => cpSync(from,to,{recursive:true});
function archive(rev, ...files) {
  const input = run('git',['archive',rev,...files],{maxBuffer:64*1024*1024});
  run('tar',['-xf','-','-C',stage],{input});
}
try {
  if (before) archive(base,'app','scripts/build-app.mjs');
  else for(const path of ['app','scripts/build-app.mjs']) copy(path,join(stage,path));
  // Only the static catalog and its existing UI. No checkout, merge or changes to app/api.
  if (!classic) {
    archive(pages,'assets/products','assets/venues');
    // Preview the Pages-only venue badges and example-store detail routes together.
    if (!before) archive('2fae912b4c2bfdf2327ee6e615528f503e9709b0','app/components/FrontPage.tsx',
      'app/pages/ExperienceDetail.tsx','app/pages/VisitPreview.tsx','app/components/map/RelatedPlaces.tsx');
    const input=run('git',['diff','-U1',base+'...'+pages,'--','scripts/build-app.mjs','app/api',
      'app/runtime.d.ts','app/data','app/styles','app/components/ui.tsx','app/components/map',
      'app/map/naverSdk.ts','app/pages/Experience*',...(before?['app/pages/Home.tsx','app/pages/VisitPreview.tsx']:[':(exclude)app/pages/ExperienceDetail.tsx'])]);
    run('patch',['--batch','-p1','--fuzz=0'],{cwd:stage,input,stdio:['pipe','inherit','inherit']});
  }
  copy('assets/icons',join(stage,'assets/icons'));
  copy('server/journey.mjs',join(stage,'server/journey.mjs'));
  run(process.execPath,['scripts/build-app.mjs'],{cwd:stage,stdio:'inherit',env:{...process.env,BASE:'/STAMPY/'}});
  const dest=join(root,'public','STAMPY');
  rmSync(dest,{force:true,recursive:true});
  for (const file of readdirSync(stage)) if(!['server','scripts','app'].includes(file)) copy(join(stage,file), join(dest,file));
  for(const dir of ['fonts','review-tree','campaigns','auth']) copy('assets/'+dir,join(dest,'assets',dir));
  writeFileSync(join(dest,'assets/map-config.js'), 'window.STAMPY_MAP_CONFIG = Object.freeze({});');
  console.log('Preview root:',join(root,'public'));
} finally {
  rmSync(stage,{recursive:true,force:true});
}
