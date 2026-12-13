import http from 'node:http';
const req=http.get({host:'127.0.0.1',port:process.env.PORT||3000,path:'/api/v1/health',
  headers:{host:new URL(process.env.APP_BASE_URL).host}},res=>{
  let data='';
  res.on('data',chunk=>data+=chunk);
  res.on('end',()=>{if(res.statusCode!==200||JSON.parse(data).data.database!==1)process.exitCode=1});
});
req.setTimeout(4000,()=>req.destroy(Error('timeout')));
