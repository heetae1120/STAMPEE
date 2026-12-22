import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {out,buildPreview} from './build.mjs';

const types = {html:'text/html',css:'text/css',js:'text/javascript',webp:'image/webp',
  jpg:'image/jpeg',woff2:'font/woff2',woff:'font/woff',txt:'text/plain'};
await buildPreview();
createServer(async(req,res)=>{
  const path = req.url.split('?')[0];
  const name = path === '/' ? 'index.html' : path.slice(1);
  const ext = name.split('.').at(-1);
  if (!['GET','HEAD'].includes(req.method) || !/^[\w-]+\.\w+$/.test(name) || !Object.hasOwn(types,ext)) {
    res.writeHead(404).end();
    return;
  }
  try {
    const data = await readFile(join(out,name));
    res.writeHead(200,{'Content-Type':types[ext], 'X-Content-Type-Options':'nosniff',
      'X-Robots-Tag':'noindex, nofollow','Cache-Control':'no-cache'}).end(data);
  } catch {res.writeHead(404).end()}
}).listen(Number(process.env.PORT || 3012), '127.0.0.1', function(){
  console.log('STAMPY preview http://127.0.0.1:'+this.address().port+'/');
});
