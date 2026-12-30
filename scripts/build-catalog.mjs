// Isolated, browser-only catalogue. The membership Docker image never serves this tree.
import {execFileSync} from 'node:child_process';
import {cpSync,readFileSync,writeFileSync,readdirSync,lstatSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {pagesMapConfig,publicMapId} from './pages-map-config.mjs';

const out='.stampy-local/catalog';
const id=publicMapId(process.env.NAVER_MAP_CLIENT_ID);
const revision=process.env.RENDER_GIT_COMMIT || 'local';
if (revision!=='local' && !/^[a-f0-9]{40}$/.test(revision)) throw Error('Invalid revision');
if (process.env.RENDER_GIT_BRANCH && !['main','develop'].includes(process.env.RENDER_GIT_BRANCH))
  throw Error('Unexpected deployment branch');
rmSync(out,{recursive:true,force:true});
execFileSync(process.execPath,['scripts/build-app.mjs','--catalog'],{stdio:'inherit'});
for (const path of ['classic.html','campaigns.html','styles.css','vendor','assets']){
  cpSync(path,join(out,path),{recursive:true,filter:file=>{
    if (file==='assets/app'||file==='assets/map-config.js') return false;
    if (lstatSync(file).isSymbolicLink()||file.split('/').some(x=>x.startsWith('.'))) throw Error('Unsafe public path');
    return true;
  }});
}
writeFileSync(join(out,'assets/map-config.js'),id ? pagesMapConfig(id) : 'window.STAMPY_MAP_CONFIG = Object.freeze({});\n');
writeFileSync(join(out,'robots.txt'),'User-agent: *\nDisallow: /\n');
writeFileSync(join(out,'release.json'),JSON.stringify({mode:'catalog',revision})+'\n');
for (const file of readdirSync(out,{recursive:true})) {
  if (/\.html$/.test(file)) {
    const content=readFileSync(join(out,file),'utf8');
    if (file!=='classic.html' && file!=='campaigns.html' && !content.includes('<base href="/">')) throw Error('Invalid root path');
  }
}
