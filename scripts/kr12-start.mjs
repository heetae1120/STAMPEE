// The no-credentials cover and the reviewed production processes are mutually exclusive.
try{
  const [role,...extra]=process.argv.slice(2),e=process.env;
  if(extra.length||!['web','worker'].includes(role))throw Error();
  if(e.STAMPEE_STANDBY==='true'){
    if(role!=='web')throw Error();
    const {standby}=await import('../server/standby.mjs');
    const server=await standby(e);
    server.listen(Number(e.PORT||3000),'0.0.0.0');
    for(const signal of ['SIGTERM','SIGINT'])process.once(signal,()=>server.close());
  }else{
    if(e.STAMPEE_STANDBY!=='false')throw Error();
    const {checkPublicRuntime}=await import('./kr12-runtime.mjs');
    const check=await checkPublicRuntime(role==='web'?'full-web':'verify-worker');
    if(check.status!=='CHECKED_ONLY'){
      console.error(JSON.stringify(check));throw Error();
    }
    if(role==='web')await import('../server/hosted.mjs');
    else await import('../server/worker.mjs');
  }
}catch{console.error('STAMPEE_START_BLOCKED');process.exitCode=1}
