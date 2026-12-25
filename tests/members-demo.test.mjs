import {pagesBase} from '../scripts/pages-path.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {chromium,until} from './helpers/chromium.mjs';

test('Unmodified Pages files · demo login and saved local profile stay separate from the API',async t=>{
  const origin='http://127.0.0.1:3610';
  const server=spawn(process.execPath,['scripts/serve.mjs'],{
    env:{...process.env,PORT:'3610',BASE:pagesBase},stdio:['ignore','pipe','ignore']
  });
  const exited=once(server,'exit');
  t.after(async()=>{
    if(server.exitCode===null&&server.signalCode===null)server.kill();
    await exited;
  });
  const ok=await Promise.race([once(server.stdout,'data').then(([line])=>line.toString().includes(origin)),exited.then(()=>false)]);
  assert(ok,'Start isolated Pages preview on port 3610');
  const {open,evaluate,waitFor,click,exceptions}=await chromium(t,null,{origin,mount:pagesBase.slice(0,-1)});
  await open('/login/');
  await waitFor('.login-kinds');
  assert.equal(await evaluate("!!document.querySelector('input[type=password],meta[name=stampy-auth]')"),false);
  await click('.login-card form button.btn-primary');
  await until(()=>evaluate("location.pathname.startsWith("+JSON.stringify(pagesBase+"my")+")&&!!localStorage.getItem('stampy.demo.v1')"),'demo login');
  await open('/my/profile/');
  await waitFor('.profile-form');
  assert.equal(await evaluate("performance.getEntriesByType('resource').some(x=>new URL(x.name).pathname.startsWith('/api/v1/'))"),false);
  assert.deepEqual(exceptions,[]);
});
