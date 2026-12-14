// Deliberately separate from scripts/build-app.mjs and all public routes.
import { build } from 'esbuild';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('.', import.meta.url));
export const out = fileURLToPath(new URL('../../.stampy-local/phase12/', import.meta.url));
const head = `<!doctype html>
<html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow,noarchive">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' data:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'none'; base-uri 'none'; form-action 'none'">
<title>STAMPY · 아트 디렉션</title>`;
const body = '</head><body><div id="root"></div>';
const end = '</body></html>';

export async function buildPreview(offline = false) {
  const image = offline ? 'dataurl' : 'file';
  await mkdir(out, {recursive:true});
  const {outputFiles} = await build({
    absWorkingDir:root, entryPoints:['preview.jsx'], outfile:join(out, 'preview.js'),
    loader:{'.jpg':image, '.webp':image, '.woff2':image},
    bundle:true, minify:true, write:false, jsx:'automatic', target:'es2022',
    legalComments:'inline', define:{'process.env.NODE_ENV':'"production"'}
  });
  if (!offline) {
    for (const f of outputFiles) await writeFile(f.path, f.contents);
    await writeFile(join(out,'index.html'), head+'<link rel="stylesheet" href="./preview.css">'+body+
      '<script src="./preview.js"></script>'+end);
    console.log('Built', join(out,'index.html'));
  } else {
    const css = outputFiles.find(f=>f.path.endsWith('.css')).text;
    const js = outputFiles.find(f=>f.path.endsWith('.js')).text;
    const file = join(out,'STAMPY-12.html');
    const licenses = await Promise.all(['LICENSE-Pretendard.txt','fredoka/LICENSE-Fredoka.txt']
      .map(f=>readFile(join(root,'../../assets/fonts',f),'utf8')));
    await writeFile(file,head+'<style>'+css+'</style>'+body+'<script>'+js+'</script>'+
      '<pre hidden>'+licenses.join('\n').replaceAll('&','&amp;').replaceAll('<','&lt;')+'</pre>'+end);
    console.log('Offline', file);
  }
  for (const name of ['LICENSE-Pretendard.txt','fredoka/LICENSE-Fredoka.txt']) {
    const license = await readFile(join(root,'../../assets/fonts',name));
    await writeFile(join(out,name.split('/').pop()),license);
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await buildPreview();
  if (process.argv.includes('--offline')) await buildPreview(true);
}
