import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';

// The optional worker image isolates rendering in a short-lived child. It
// inherits no credentials and only receives the escaped, stored report.
export function renderPaged(html,footer,timeoutMs,dir){
  return new Promise((resolve,reject)=>{
    const child=spawn('/opt/pdf/bin/python',['-I',fileURLToPath(new URL('./paged.py',import.meta.url))],{
      env:{HOME:dir,TMPDIR:dir,LANG:'C.UTF-8',PATH:'/usr/bin:/bin'},cwd:dir,stdio:['pipe','pipe','ignore']
    });
    const chunks=[];
    let size=0;
    const timer=setTimeout(()=>child.kill('SIGKILL'),timeoutMs);
    child.on('error',()=>{clearTimeout(timer);reject(Error('PDF renderer unavailable'))});
    child.stdin.on('error',()=>child.kill('SIGKILL'));
    child.stdout.on('data',b=>{
      size+=b.length;
      if(size>32*1024*1024)child.kill('SIGKILL');
      else chunks.push(b);
    });
    child.once('close',code=>{
      clearTimeout(timer);
      if(code!==0||!chunks.length||chunks[0].subarray(0,5).toString()!=='%PDF-')return reject(Error('Invalid renderer output'));
      resolve(Buffer.concat(chunks));
    });
    child.stdin.end(JSON.stringify({html,footer}));
  });
}
