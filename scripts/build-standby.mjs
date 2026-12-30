// Isolated, server-rendered cover for the canonical host. No JS is served.
import {build} from 'esbuild';
import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';

const out=process.argv.includes('--catalog')?'.stampy-local/catalog-guide/':'dist/standby/';
await mkdir(out,{recursive:true});
await build({entryPoints:['app/launch/Standby.tsx'],outfile:out+'page.mjs',platform:'node',
  jsx:'automatic',format:'esm',bundle:true,packages:'external',loader:{'.webp':'dataurl'}});
const css="@font-face{font-family:Pretendard;src:url('/pretendard.woff2') format('woff2');font-weight:100 900;font-display:swap}\n"+
  (await readFile('app/styles/base.css','utf8')).replaceAll('../art/fonts/','/')+'\n'+
  await readFile('app/launch/standby.css','utf8');
await writeFile(out+'standby.css',css);
for(const asset of ['gasoekone.woff2','archivoblack.woff2','gasoekone.txt','archivoblack.txt'])
  await copyFile('app/art/fonts/'+asset,out+asset);
await copyFile('assets/fonts/PretendardVariable.woff2',out+'pretendard.woff2');
await copyFile('assets/fonts/LICENSE-Pretendard.txt',out+'pretendard.txt');
await copyFile('app/art/favicon.svg',out+'favicon.svg');
