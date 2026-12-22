// Public browsing only. The host still needs a reviewed CSP and runtime opt-in.
type Options={analytics:boolean;ads:boolean;ga?:string;gtm?:string;pixel?:string};
type Pixel=((...args:unknown[])=>void)&{queue:unknown[][];callMethod?:(...args:unknown[])=>void;loaded:boolean;version:string};
type Host={dataLayer?:unknown[];fbq?:Pixel;[key:string]:unknown};
export function installTags(cfg:Options,host:Host,load:(url:string)=>()=>void){
 const cleanup:(()=>void)[]=[];
 if(!cfg.analytics)return ()=>{};
 const layer=host.dataLayer??=[];
 function gtag(..._args:unknown[]){layer.push(arguments)}
 const statuses=(yes:boolean)=>({analytics_storage:yes?'granted':'denied',ad_storage:yes&&cfg.ads?'granted':'denied',
   ad_personalization:yes&&cfg.ads?'granted':'denied',ad_user_data:yes&&cfg.ads?'granted':'denied'});
 const container=cfg.gtm&&/^GTM-[A-Z0-9]{4,20}$/.test(cfg.gtm);
 const direct=cfg.ga&&/^G-[A-Z0-9]{5,20}$/.test(cfg.ga)&&!container;
 if(container||direct)gtag('consent','default',statuses(true));
 if(container){
   layer.push({'gtm.start':Date.now(),event:'gtm.js'});
   cleanup.push(load('https://www.googletagmanager.com/gtm.js?id='+cfg.gtm));
 }else if(direct){
   host['ga-disable-'+cfg.ga]=false;
   gtag('js',new Date());
   gtag('config',cfg.ga,{send_page_view:false,allow_google_signals:cfg.ads});
   cleanup.push(load('https://www.googletagmanager.com/gtag/js?id='+cfg.ga));
 }
 if(!container&&cfg.ads&&cfg.pixel&&/^\d{5,24}$/.test(cfg.pixel)){
   const pixel:Pixel=host.fbq??Object.assign((...args:unknown[])=>{
     if(pixel.callMethod)pixel.callMethod(...args);else pixel.queue.push(args);
   },{queue:[] as unknown[][],loaded:true,version:'2.0'});
   host.fbq=pixel;
   pixel('consent','grant');pixel('init',cfg.pixel);
   cleanup.push(load('https://connect.facebook.net/en_US/fbevents.js'));
 }
 return ()=>{
   if(container||direct)gtag('consent','update',statuses(false));
   if(direct)host['ga-disable-'+cfg.ga]=true;
   host.fbq?.('consent','revoke');
   for(const remove of cleanup)remove();
 };
}

export function browserTags(cfg:Options){
 return installTags(cfg,window as unknown as Host,url=>{
   const script=document.createElement('script');
   script.src=url;script.async=true;script.referrerPolicy='no-referrer';
   document.head.appendChild(script);
   return ()=>script.remove();
 });
}
