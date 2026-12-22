
import {config} from './config.mjs';
import {connect} from './postgres.mjs';
import { seed } from './db.mjs';
import { createAppServer } from './http.mjs';
import { runReviewerReminders } from './reviewer.mjs';
import { runScheduledAutomation } from './automation.mjs';
import { seedDevelopmentCampaigns, seedDevelopmentRewards } from './fixtures.mjs';
const c=config();
if(c.hosted||c.selected.AUTH==='supabase')throw Error('Use hosted entrypoint');
const {mode,port}=c;
const db=await connect(c);
if((await db.query('SELECT 1 FROM identity_runtime')).rows.length)throw Error('Use auth entrypoint');
await seed(db);
await seedDevelopmentCampaigns(db);
await seedDevelopmentRewards(db);
const app=createAppServer(db,{mode,runtime:c,reportError:(error,id)=>console.error(id,error.code??error.name)});
app.listen(port,'127.0.0.1',()=>console.log('STAMPY local: http://127.0.0.1:'+port+'/STAMPY/'));
if(!db.native){
let reminderRun;
const timer=setInterval(()=>{
  if(reminderRun)return;
  reminderRun=runReviewerReminders(db).catch(error=>console.error('Reviewer reminders:',error.code??error.name))
    .finally(()=>{reminderRun=undefined;});
},60000);
timer.unref();
// Operational automation only flags inbox work and sends deduplicated reminders (see docs/OPERATIONAL_AUTOMATION.md).
let automationRun;
const automationTimer=setInterval(()=>{
  if(automationRun)return;
  automationRun=runScheduledAutomation(db).catch(error=>console.error('Automation:',error.code??error.name))
    .finally(()=>{automationRun=undefined;});
},600000);
automationTimer.unref();
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>{
  clearInterval(timer);clearInterval(automationTimer);
  app.close(async()=>{await reminderRun;await automationRun;await db.close();});
});
 }else for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>app.close(()=>db.close()));
