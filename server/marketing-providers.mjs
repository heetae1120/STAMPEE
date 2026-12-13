// Offline contract previews only. No script loader, remote transport or production drain.
const ga={sign_up_complete:'sign_up',business_signup_complete:'sign_up',search_campaign:'search',add_to_favorites:'add_to_wishlist',view_service_product:'view_item'};
const meta={sign_up_complete:'CompleteRegistration',business_signup_complete:'CompleteRegistration',view_business_landing:'ViewContent',begin_checkout:'InitiateCheckout',purchase:'Purchase'};
export function configured(env=process.env){
 return {GA4:/^G-[A-Z0-9]{5,20}$/.test(env.GA4_MEASUREMENT_ID),GTM:/^GTM-[A-Z0-9]{4,20}$/.test(env.GTM_CONTAINER_ID),
   Pixel:/^\d{5,24}$/.test(env.META_PIXEL_ID),CAPI:!!env.META_CAPI_ACCESS_TOKEN,
   Google:!!env.GOOGLE_SITE_VERIFICATION,Naver:!!env.NAVER_SITE_VERIFICATION,Kakao:!!env.KAKAO_JS_KEY,Sentry:!!env.SENTRY_DSN};
}
export function preview(e,env={}){
 const result={external:false,debug:env.GA4_DEBUG==='true',channels:{}};
 const cfg=configured(env);
 if(!e.consent?.analytics||!['LOCAL','MOCK','TEST','PRODUCTION'].includes(e.mode))return result;
 if(['purchase','refund','repeat_purchase'].includes(e.name)&&(!e.order_id||e.origin!=='server'||!Number.isInteger(e.amount)||e.amount<=0))return result;
 const data={event_id:e.id,event_version:e.version,user_type:e.actor_type,source:e.origin,
   ...(e.campaign_id?{campaign_id:e.campaign_id}:{}),...(e.product?{item_id:e.product}:{}),
   ...(e.order_id?{transaction_id:e.order_id,value:e.amount,currency:'KRW'}:{})};
 const event=ga[e.name]??e.name;
 if(cfg.GTM)result.channels.dataLayer=[{event,consent:{analytics:true,ads:e.consent.ads},...data}];
 else if(cfg.GA4)result.channels.ga4=[['config',env.GA4_MEASUREMENT_ID,{send_page_view:false,debug_mode:result.debug}],['event',event,data]];
 const name=meta[e.name];
 if(e.consent.ads&&name){
   if(cfg.Pixel)result.channels.pixel=['track',name,data,{eventID:e.id}];
   if(cfg.CAPI)result.channels.capi={event_name:name,event_id:e.id,event_time:Math.floor(+new Date(e.occurred_at)/1000),action_source:'website',custom_data:data};
 }
 return result;
}
export async function rehearse(payload,local){
 if(!payload?.channels.capi||payload.external!==false)return 'disabled';
 for(let attempt=1;attempt<=3;attempt++){
   const code=await local(structuredClone(payload.channels.capi),attempt).catch(()=>503);
   if(code>=200&&code<300)return 'simulated';
   if(code<500&&code!==429)break;
 }
 return 'failed';
}
