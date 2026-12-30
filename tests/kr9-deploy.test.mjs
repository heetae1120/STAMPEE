import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {parseEnv} from 'node:util';
import {createServer} from 'node:http';
import {inspectRelease,inspectRuntime} from '../scripts/kr9-deploy.mjs';
import {healthy} from '../scripts/health.mjs';

const example=parseEnv(await readFile(new URL('../.env.private-beta.example',import.meta.url),'utf8'));
const random=()=>randomBytes(32).toString('hex');
const sha=random().slice(0,40);
const origin='https://beta-testing.onrender.com';
function testDatabase(){
  const url=new URL('postgresql://stampy_runtime@db.beta.supabase.co/postgres');
  url.password=random();
  return url.href;
}
const target=()=>({...example,STAMPY_RELEASE_SHA:sha,APP_BASE_URL:origin,AUTH_SEND_ENABLED:'true',
  EVIDENCE_STORAGE_APPROVED:'true',DATABASE_URL:testDatabase(),
  SUPABASE_URL:'https://beta.supabase.co',SUPABASE_SERVER_SECRET_KEY:random(),SUPABASE_PUBLISHABLE_KEY:random(),
  ENCRYPTION_KEY:random(),SESSION_SECRET:random(),EMAIL_FROM:'sender@example.org',
  RESEND_ACCOUNT_EMAIL:'owner@example.org',AUTH_TEST_RECIPIENTS:'owner@example.org,second@example.org',
  RESEND_API_KEY:'re_'+random(),RESEND_WEBHOOK_SECRET:'whsec_'+random(),
  NODE_ENV:'production',RENDER:'true',RENDER_SERVICE_TYPE:'web',RENDER_EXTERNAL_URL:origin,
  RENDER_GIT_COMMIT:sha,RENDER_GIT_BRANCH:'feature/kr-stage-9-infrastructure'});

test('KR9 · 초대 승인 전까지 웹과 작업자 모두 설정 검사에서 차단하고 민감값을 남기지 않는다',async()=>{
  for(const settings of [{},example,{...target(),FREE_RECRUITMENT_ENABLED:'false'}]){
    const result=await inspectRelease(settings);
    assert.equal(result.status,'BLOCKED');
    assert(!result.issues.includes('TEST_GATEWAY'));
  }
  const e=target();
  for(const role of ['web','worker']){
    const env=role==='web'?e:{...e,RENDER_SERVICE_TYPE:role,STAMPY_PDF_ENGINE:'weasyprint'};
    const r=await inspectRelease(env,role,sha);
    assert.deepEqual(r.issues,['INVITATION_RELEASE','EVIDENCE_STORAGE']);
    assert.equal(r.status,'BLOCKED');
    assert.equal(r.database,'NOT_RUN');
    assert.equal(r.storage,'NOT_RUN');
    const out=spawnSync(process.execPath,['scripts/kr9-deploy.mjs','verify-'+role],{env,encoding:'utf8'});
    assert.equal(out.status,1);
    assert.equal(JSON.parse(out.stdout).database,'NOT_RUN');
    for(const [key,value] of Object.entries(example)){
      if(!value)assert(!(out.stdout+out.stderr).includes(env[key]),key);
    }
  }
});
test('KR9 · 배포 버전, 호스트, 역할 및 금지된 외부 설정 혼용 차단',async()=>{
  const e=target();
  for(const [patch,code] of [
    [{APP_ENV:'production'},'APP_ENV'],[{APP_ENV:'test'},'APP_ENV'],
    [{APP_BASE_URL:'https://stampy-staging.onrender.com'},'BETA_ORIGIN'],
    [{RENDER_EXTERNAL_URL:'https://elsewhere.onrender.com'},'WEB_TARGET'],
    [{RENDER_GIT_BRANCH:'main'},'BRANCH'],[{RENDER_SERVICE_TYPE:'worker'},'SERVICE_ROLE'],
    [{RENDER_GIT_COMMIT:random().slice(0,40)},'IMAGE_REVISION'],[{IS_PULL_REQUEST:'true'},'RENDER'],
    [{PAYMENT_MODE:'MOCK'},'PAYMENT_MODE'],[{FREE_RECRUITMENT_ENABLED:'false'},'FREE_RECRUITMENT_ENABLED'],
    [{PUBLIC_SIGNUP_ENABLED:'true'},'PUBLIC_SIGNUP_ENABLED'],[{PRIVATE_BETA_ENABLED:'false'},'PRIVATE_BETA_ENABLED'],
    [{TOSS_MID:random()},'ISOLATED_SECRETS'],[{APPROVE_MIGRATION:'staging'},'ISOLATED_SECRETS'],
    [{KAKAO_CLIENT_SECRET:random()},'ISOLATED_SECRETS'],[{NAVER_CLIENT_ID:random()},'ISOLATED_SECRETS']
  ]){
    const result=await inspectRelease({...e,...patch},'web',sha);
    assert(result.issues.includes(code),code);
    assert.equal(result.database,'NOT_RUN');
  }
  assert((await inspectRelease(e,'web','')).issues.includes('IMAGE_REVISION'));
  assert((await inspectRelease(e,'worker',sha)).issues.includes('PDF_ENGINE'));
});
test('KR9 · 복원 연습 DB와 잘못된 DB 바인딩은 읽기 전용 점검에서 거부한다',async()=>{
  for(const row of [{mode:'production',name:'postgres'},{mode:'staging',name:'stampy_test_restore_snapshot'}]){
    const commands=[];
    const db={transaction:run=>run({exec:sql=>commands.push(sql),query:sql=>{
      commands.push(sql);return {rows:[row]};
    }})};
    await assert.rejects(inspectRuntime(db,{mode:'staging'}),/not eligible/);
    assert.match(commands[0],/READ ONLY/);
    assert.equal(commands.length,3);
  }
});
test('KR9 · HTTP 상태 검사는 일치한 서버와 DB 응답만 허용한다',async t=>{
  let data;
  const server=createServer((req,res)=>{
    assert.equal(req.url,'/api/v1/health');
    assert.equal(req.headers.host,new URL(origin).host);
    res.end(data);
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  const e={APP_ENV:'staging',APP_BASE_URL:origin,PORT:server.address().port};
  data=JSON.stringify({data:{mode:'staging',database:1,status:'ok'}});
  assert.equal(await healthy(e),true);
  assert.equal(await healthy({...e,APP_ENV:'production'}),false);
  for(data of ['<html>error</html>','x'.repeat(2100),JSON.stringify({data:{mode:'staging',database:0,status:'ok'}})]){
    assert.equal(await healthy(e),false);
  }
});
test('KR9 · Render 두 프로세스는 같은 격리 설정과 버전에서 수동으로만 시작한다',async()=>{
  const blueprint=await readFile(new URL('../deploy/render-private-beta.yaml',import.meta.url),'utf8');
  assert.equal(blueprint.match(/autoDeployTrigger: "off"/g)?.length,2);
  assert.equal(blueprint.match(/branch: feature\/kr-stage-9-infrastructure/g)?.length,2);
  assert(!/TOSS_|db:migrate|approve_migration|stampy-staging|branch: main/i.test(blueprint));
  for(const role of ['web','worker']){
    assert(blueprint.includes('preDeployCommand: node scripts/kr9-deploy.mjs verify-'+role));
    assert(blueprint.includes('dockerCommand: node scripts/kr9-deploy.mjs '+role));
  }
  for(const [key,value] of Object.entries(example)){
    assert(blueprint.includes('key: '+key+'\n        '+(value?'value: "'+value+'"':'sync: false')),key);
    if(!value)assert(blueprint.includes('envVarKey: '+key+'\n'),key);
  }
});

test('custom dev domain still needs the approved staging project, develop branch and exact Render service',async()=>{
  const host='beta-testing.onrender.com';
  const e={...target(),APP_BASE_URL:'https://dev.stampee.co.kr',RENDER_GIT_BRANCH:'develop',
    STAMPEE_DEV_RENDER_HOST:host,RENDER_EXTERNAL_HOSTNAME:host};
  const check=async patch=>(await inspectRelease({...e,...patch},'web',sha)).issues;
  assert.deepEqual(await check({}),['INVITATION_RELEASE','EVIDENCE_STORAGE']);
  assert((await check({APP_BASE_URL:'https://stampee.co.kr'})).includes('BETA_ORIGIN'));
  assert((await check({RENDER_GIT_BRANCH:'main'})).includes('BRANCH'));
  assert((await check({STAMPEE_DEV_RENDER_HOST:'other.onrender.com'})).includes('WEB_TARGET'));
  assert((await check({RENDER_EXTERNAL_HOSTNAME:'other.onrender.com'})).includes('WEB_TARGET'));
});
