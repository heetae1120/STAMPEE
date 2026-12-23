import {readFile,readdir} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {requirements} from '../server/config.mjs';

const tracked=execFileSync('git',['ls-files','-z'],{encoding:'utf8'}).split('\0').filter(Boolean);
const forbidden=/(?:-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|(?:live|test)_sk_[A-Za-z0-9]{12,}|sb_secret_[A-Za-z0-9_-]{15,}|ghp_[A-Za-z0-9]{30,}|postgres(?:ql)?:\/\/[^\s:]+:[^\s@$]{8,}@)/;
for(const path of tracked){
  if(/(^|\/)\.env($|\.)/.test(path)&&!path.endsWith('.example'))throw Error('Tracked environment file: '+path);
  if(/\.(ts|tsx|mjs|js|md|example|yml|yaml|json|html|sql|py)$/.test(path)&&forbidden.test(await readFile(path,'utf8')))throw Error('Possible credential in '+path);
}
const secrets=['STAGING_SOCIAL_INVITE','RESEND_ACCOUNT_EMAIL','RESEND_WEBHOOK_SECRET','AUTH_TEST_RECIPIENTS','ADMIN_INVITE_EMAIL','TOSS_WEBHOOK_SECRET','TOSS_WEBHOOK_SECRET_PREVIOUS','META_CAPI_ACCESS_TOKEN','NTS_SERVICE_KEY','DATABASE_URL','KAKAO_CLIENT_SECRET','NAVER_CLIENT_SECRET',...Object.values(requirements).flat()]
  .filter(k=>!['NAVER_MAP_CLIENT_ID','SUPABASE_PUBLISHABLE_KEY','TOSS_CLIENT_KEY'].includes(k));
for(const file of await readdir('dist',{recursive:true})){
  if(!/\.(html|css|js)$/.test(file))continue;
  const content=await readFile('dist/'+file,'utf8');
  if(forbidden.test(content)||/campaign-ops|ceramic-mug-set|might-pizza|reqm-qp1000c|stampy\.demo\.v1|\/dev\/(session|identities|logout)|STAMPY_SECRET_CANARY/.test(content)||
      secrets.some(k=>content.includes(k)||(process.env[k]?.length>=10&&content.includes(process.env[k]))))
    throw Error('Unsafe production bundle: '+file);
}
console.log('Tracked sources and hosted bundle checked');
