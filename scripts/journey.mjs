import {execFileSync,fork} from 'node:child_process';
import {randomBytes,randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {existsSync} from 'node:fs';
import {mkdir,readFile,rename,rm,writeFile} from 'node:fs/promises';
import {createServer} from 'node:net';
import {setTimeout as wait} from 'node:timers/promises';
import {SignJWT} from 'jose';
import {config} from '../server/config.mjs';
import {campaignTime,journeyTarget} from '../server/journey.mjs';

const key=()=>randomBytes(32).toString('hex');
const privateFile={flag:'wx',mode:0o600};
const kst=iso=>new Date(Date.parse(iso)+9*3600000).toISOString().slice(0,16);

export function checkHost(env){
  if(Object.keys(env).some(k=>/^(DATABASE_|PGHOST|PGSERVICE|PGPORT|SUPABASE_|STAMPY_JOURNEY|PUBLIC_SOCIAL_SIGNUP_ENABLED|FREE_RECRUITMENT_ENABLED|TOSS_|RESEND_|APP_BASE_URL|PAYMENT_|AUTH_PROVIDER|EMAIL_PROVIDER|SESSION_SECRET|ENCRYPTION_KEY|COMPOSE_FILE|DOCKER_HOST|KAKAO_|NAVER_)/i.test(k)&&env[k])||
     [env.NODE_ENV,env.APP_ENV,env.STAMPY_ENV].some(v=>v&&!['test','development'].includes(v)))
    throw Error('외부 설정이 없는 새 터미널에서 실행하세요.');
}
function docker(args,env){
  try{return execFileSync('docker',args,{env,encoding:'utf8',stdio:['ignore','pipe','pipe'],windowsHide:true}).trim()}
  catch(error){
    // Never print command arguments, environment or the daemon's raw response.
    const message=String(error.stderr??'');
    if(/port is already allocated|failed to bind|address already in use/i.test(message))
      throw Error('실습 포트를 다른 프로세스에서 사용 중입니다.');
    if(/network|iptables|endpoint/i.test(message))
      throw Error('Docker 로컬 네트워크와 포트 연결 상태를 확인하세요.');
    if(/unhealthy|dependency failed/i.test(message))
      throw Error('로컬 DB와 인증 컨테이너의 준비 상태를 확인하세요.');
    throw Error('Docker Desktop과 Compose v2, 로컬 포트 및 이미지 준비 상태를 확인하세요.');
  }
}
function localDocker(){
  if(!/^(unix|npipe):\/\//.test(docker(['context','inspect','--format','{{.Endpoints.docker.Host}}'])))
    throw Error('로컬 Docker 엔진만 사용할 수 있습니다.');
}
async function ensurePortAvailable(port,claim){
  const probe=createServer(socket=>socket.destroy());
  try{probe.listen(port,'127.0.0.1');await once(probe,'listening')}
  catch{throw Error('이미 사용 중인 로컬 포트 '+port+' · 기존 프로세스를 확인하세요.')}
  try{return await claim?.()}
  finally{await new Promise(resolve=>probe.close(resolve))}
}

async function running(file){
  const value=await readFile(file,'utf8');
  if(!/^[1-9][0-9]{0,9}$/.test(value))throw Error('실행 기록을 확인하세요.');
  try{process.kill(Number(value),0);return true}
  catch(error){if(error.code==='ESRCH')return false;throw error}
}

// Reserve the app port while replacing a dead launcher's PID. Two starts
// must never both take ownership of the same persistent member environment.
export async function claimRun({dir,port}){
  const file=dir+'/running';
  await ensurePortAvailable(port,async()=>{
    if(existsSync(file)&&await running(file))throw Error('이미 실행 중인 실습입니다.');
    const temp=file+'.'+randomUUID();
    await writeFile(temp,String(process.pid),privateFile);
    try{await rename(temp,file)}finally{await rm(temp,{force:true})}
  });
}

export async function setClock(j,value){
  if(value!=='live'){
    if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value))throw Error('한국 시각 예시 2027-04-03T10:00');
    const date=Date.parse(value+':00+09:00');
    if(!Number.isFinite(date)||kst(new Date(date).toISOString())!==value||date<Date.now()-60000||date>Date.now()+365*86400000)
      throw Error('현재부터 365일 이내의 한국 시각을 입력하세요.');
    value=new Date(date).toISOString();
  }
  const file=j.dir+'/clock',temp=file+'.'+randomUUID();
  await writeFile(temp,value,privateFile);
  await rename(temp,file);
}

async function settings(j,name,free=j.free){
  await mkdir(j.dir,{recursive:true,mode:0o700});
  const path=j.dir+'/keys.json';
  if(!existsSync(path)){
    const values={project:'stampy-'+name+'-'+key().slice(0,12),password:key(),jwt:key(),session:key(),encryption:key()};
    await writeFile(path,JSON.stringify(values),privateFile);
  }
  const keys=JSON.parse(await readFile(path,'utf8'));
  const {project,password,jwt,session,encryption}=keys;
  if(!new RegExp('^stampy-'+name+'-[0-9a-f]{12}$').test(project)||
    ![password,jwt,session,encryption].every(v=>/^[a-f0-9]{64}$/.test(v)))throw Error('로컬 설정을 확인하세요.');
  const sign=role=>new SignJWT({role}).setProtectedHeader({alg:'HS256'}).setIssuedAt().setExpirationTime('30d').sign(Buffer.from(jwt));
  const env={APP_ENV:'test',PORT:String(j.port),STAMPY_JOURNEY:name,LAB_PASSWORD:password,
    DATABASE_URL:`postgresql://postgres:${password}@127.0.0.1:${j.pg}/stampy_test_journey`,
    SESSION_SECRET:session,ENCRYPTION_KEY:encryption,AUTH_PROVIDER:'supabase',SUPABASE_AUTH_URL:j.authUrl,
    EMAIL_PROVIDER:'outbox',SUPABASE_PUBLISHABLE_KEY:await sign('anon'),SUPABASE_SERVER_SECRET_KEY:await sign('service_role'),
    ...(j.social?{BUSINESS_LOOKUP_PROVIDER:'mock'}:{}),
    ...(free?{FREE_RECRUITMENT_ENABLED:'true'}:{}),
    ...(j.members||free?{PAYMENT_PROVIDER:'disabled',PAYMENT_MODE:'OFF',PAYMENT_ENABLED:'false'}:
      {PAYMENT_PROVIDER:'mock',PAYMENT_MODE:'MOCK',PAYMENT_ENABLED:'true'})};
  config(env);
  const compose=(...args)=>docker(['compose','-f','compose.journey.yaml','-p',project,...args],
    {...process.env,COMPOSE_DISABLE_ENV_FILE:'1',JOURNEY_PORT:String(j.port),JOURNEY_AUTH_PORT:String(j.auth),
      JOURNEY_DB_PORT:String(j.pg),LAB_PASSWORD:password,LAB_JWT_SECRET:jwt});
  return {env,compose};
}

export async function journey({qa=false,free=false,socialLab=false,owner=false,social=false,mockCard=false,members=false,beta=false,privateBeta=false}={}){
  if(socialLab)free=true;
  if(free&&(members||beta||mockCard||social||privateBeta))throw Error('별도 무료 모집 환경을 사용하세요.');
  if(privateBeta&&(members||social||mockCard||beta))throw Error('초대 전용 환경 옵션을 확인하세요.');
  if(beta&&(members||social||mockCard))throw Error('제한 가입 실습은 이메일과 0원 주문으로만 운영합니다.');
  if(members&&(owner||social||mockCard))throw Error('회원 서버에서는 이메일 가입만 사용할 수 있습니다.');
  if(qa&&(social||mockCard))throw Error('소셜·모의 카드 실습은 수동 환경 전용입니다.');
  checkHost(process.env);
  localDocker();
  const name=qa?(socialLab?'social-qa-':members?'members-qa-':free?'free-qa-':'qa-')+key().slice(0,16):socialLab?'social':free?'free':privateBeta?'beta':members?'members':'journey';
  const j=journeyTarget(name);
  if(qa){
    await mkdir('.stampy-local',{mode:0o700,recursive:true});
    await mkdir(j.dir,{mode:0o700});
  }
  const {env,compose}=await settings(j,name,free);
  let running=false,children=[];
  const stopped=()=>children.some(p=>p.exitCode!==null||p.signalCode!==null);
  async function service(script){
    const args=owner?['--owner']:[];
    if(script==='scripts/journey-server.mjs'){
      if(beta)args.push('--beta');
      if(privateBeta)args.push('--private-beta');
      if(social||socialLab)args.push('--social');
      if(mockCard)args.push('--mock-card');
    }
    const p=fork(script,args,{env:{...process.env,...env},execArgv:[],stdio:['ignore','ignore','ignore','ipc']});
    children.push(p);
    const ready=await Promise.race([once(p,'message'),once(p,'exit').then(()=>null),wait(60000,null,{ref:false})]);
    if(!ready)throw Error('실습 서비스 시작 실패 '+script+' · 인증 설정과 DB 연결을 확인하세요.');
  }
  async function start(){
    await ensurePortAvailable(j.port);
    // A host crash can leave the two Compose services running. Only reuse
    // containers belonging to the saved local project, on their exact ports.
    const active=qa?[]:compose('ps','--status','running','--services').split(/\s+/);
    for(const [id,inside,port] of [['identity-db','5432',j.pg],['identity','9999',j.auth]]){
      if(!active.includes(id))await ensurePortAvailable(port);
      else if(compose('port',id,inside)!=='127.0.0.1:'+port)throw Error('실습 포트 연결 불일치');
    }
    compose('up','-d','--wait','--wait-timeout','100','--no-recreate');
    running=true;
    for(const [id,inside,outside] of [['identity','9999',j.auth],['identity-db','5432',j.pg]]){
      if(compose('port',id,inside)!=='127.0.0.1:'+outside)throw Error('실습 포트 연결 불일치');
    }
    for(let i=0;;i++){
      const r=await fetch(j.authUrl+'/health',{redirect:'error',signal:AbortSignal.timeout(2000)}).catch(()=>null);
      if(r?.ok)break;
      if(i>=60)throw Error('로컬 인증 서버가 준비되지 않았습니다.');
      await wait(500);
    }
    // A generated test pattern lets a new owner exercise the evidence path without any real document.
    const png=j.dir+'/sample.png';
    if(!j.members&&!existsSync(png)){
      const {default:sharp}=await import('sharp');
      const pattern=await sharp({create:{width:360,height:240,channels:3,background:'#f5ecce'}})
        .composite([{input:{create:{width:260,height:22,channels:3,background:'#e13c24'}},top:55,left:40},
          {input:{create:{width:190,height:22,channels:3,background:'#33286f'}},top:100,left:40},
          {input:{create:{width:120,height:22,channels:3,background:'#33286f'}},top:145,left:40}]).png().toBuffer();
      await writeFile(png,pattern,privateFile);
    }
    await service('scripts/journey-server.mjs');
    await service('server/worker.mjs');
    const health=await fetch(j.origin+'/api/v1/health',{redirect:'error',signal:AbortSignal.timeout(5000)});
    if((await health.json()).data?.database!==1||stopped())throw Error('앱 또는 DB 상태 확인 실패');
  }
  async function stop(){
    await Promise.all(children.map(async p=>{
      if(p.exitCode!==null||p.signalCode!==null)return;
      const exited=once(p,'exit');
      if(p.connected)p.disconnect();
      await exited;
    }));
    children=[];
    if(running)compose('stop');
    running=false;
  }
  async function dispose(){
    await stop();
    // Only this process's random, newly minted QA project can be disposed.
    if(qa){
      compose('down','--volumes');
      await rm(j.dir,{recursive:true,force:true});
    }
  }
  return {...j,env,start,stop,dispose,stopped,build:()=>build(name)};
}

function build(name){
  execFileSync(process.execPath,['scripts/build-app.mjs','--production','--journey='+name],{stdio:'inherit'});
}
async function main([action,...args]){
  const members=action==='members-start'||action==='members-stop';
  if(members){
    if(args.length)throw Error('회원 서버에는 추가 옵션을 사용할 수 없습니다.');
    action=action.slice('members-'.length);
  }
  const socialLab=action.startsWith('social-');
  if(socialLab)action=action.slice(7);
  const free=action.startsWith('free-');
  if(free)action=action.slice(5);
  const privateBeta=action.startsWith('beta-');
  if(privateBeta)action=action.slice(5);
  const name=socialLab?'social':free?'free':privateBeta?'beta':members?'members':'journey';
  const local=journeyTarget(name);
  const stopCommand=socialLab?'npm run social:stop':free?'npm run free:stop':privateBeta?'npm run beta:stop':members?'npm run members:stop':'npm run journey:stop';
  const [arg]=args;
  checkHost(process.env);
  const file=local.dir+'/running',signal=local.dir+'/stop';
  if(action==='time'){
    if(arg)await setClock(local,arg);
    console.log('공고 전용 한국 시각 '+kst(campaignTime(local,new Date().toISOString()))+' · 화면을 새로고침하세요. 진행한 상태는 돌아가지 않습니다.');
    return;
  }
  if(action==='stop'){
    if(!existsSync(local.dir+'/keys.json'))return;
    if(existsSync(file)){
      if(await running(file)){
        await writeFile(signal,'stop',{mode:0o600});
        for(let n=0;existsSync(file);n++){
          if(n>300)throw Error('실행 중인 실습 창을 확인하세요.');
          await wait(250);
        }
        return;
      }
    }
    localDocker();
    (await settings(local,name)).compose('stop');
    await rm(file,{force:true});
    return;
  }
  if(action!=='start'||args.some(a=>!['--owner','--social','--mock-card','--beta'].includes(a)))throw Error('지원하지 않는 명령입니다.');
  await mkdir(local.dir,{recursive:true,mode:0o700});
  await claimRun(local);
  let lab,exit=false;
  for(const sig of ['SIGINT','SIGTERM'])process.once(sig,()=>{exit=true});
  try{
    await rm(signal,{force:true});
    lab=await journey({members,free,socialLab,privateBeta,beta:args.includes('--beta'),owner:args.includes('--owner'),social:args.includes('--social'),mockCard:args.includes('--mock-card')});
    lab.build();
    await lab.start();
    if(free)console.log('무료 모집 · 사업자 인증과 검수 후 주문 없이 공개합니다. 결제 기능은 꺼져 있습니다.');
    if(args.includes('--beta'))console.log('제한 가입 실습 · 최고 관리자가 시스템·연동 상태에서 허용한 주소와 회원 유형만 새로 가입할 수 있습니다.');
    if(socialLab||args.includes('--social'))console.log('소셜 로그인 실습 · 이 PC의 가상 계정만 사용합니다. 외부 로그인과 연동되지 않습니다.');
    if(args.includes('--mock-card'))console.log('모의 카드 결제 실습 · 카드 정보 입력과 실제 청구 없이 모집 1건의 주문·승인 절차를 확인합니다.');
    console.log((members?'STAMPY 회원 서버 · 이메일 인증은 비공개 파일로 전달합니다.':'STAMPY 로컬 실습 · 외부 발송과 실결제 없음')+
      '\n'+lab.origin+'/signup\n'+lab.origin+'/login\n비공개 수신함 파일 '+lab.dir+'/start.html\n종료는 '+stopCommand);
    while(!exit&&!existsSync(signal)){
      if(lab.stopped())throw Error('실습 서비스가 종료되었습니다.');
      await wait(300);
    }
  }finally{
    try{await lab?.stop()}finally{await rm(file,{force:true})}
  }
}
if(import.meta.main)main(process.argv.slice(2)).catch(e=>{
  console.error(e.code==='EEXIST'?'실행 상태를 확인하고 해당 환경의 종료 명령을 사용하세요.':
    /^[가-힣D]/.test(e.message)&&!e.message.includes('\n')?e.message:'실습 설정과 Docker 상태를 확인하세요.');
  process.exitCode=1;
});
