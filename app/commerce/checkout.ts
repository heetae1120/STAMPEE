// Per-tab correlation only. The server owns prices, confirmation and publication.
// Never persist customer/payment keys or the provider's redirected URL.
export type Checkout={customerKey:string|null;orderId:string;mode:string;amount:number;clientKey:string;successUrl:string;failUrl:string};
type OrderRef={id:string;number:string;mode:string;total:number};
type ReturnInfo={id:string;orderId:string;mode:'TEST'|'PRODUCTION';amount:number};
type ReturnStore=Pick<Storage,'getItem'|'setItem'|'removeItem'>;
const pending='stampy.checkout.v1';
const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export function preparePayment(order:OrderRef,p:Checkout,origin:string){
 if((p.mode!=='TEST'&&p.mode!=='PRODUCTION')||order.mode!==p.mode||order.number!==p.orderId||
    !uuid.test(order.id)||!p.orderId.startsWith('ST_')||!uuid.test(p.orderId.slice(3))||
    !Number.isSafeInteger(p.amount)||p.amount<=0||p.amount!==order.total||
    !p.customerKey||!p.clientKey?.startsWith(p.mode==='TEST'?'test_ck_':'live_ck_')||
    !origin.startsWith('https://')||p.successUrl!==origin+'/checkout/success'||p.failUrl!==origin+'/checkout/fail')return null;
 const ref:ReturnInfo={id:order.id,orderId:p.orderId,amount:p.amount,mode:p.mode};
 return {ref,request:{
   method:'CARD',amount:{currency:'KRW',value:p.amount},
   orderName:p.mode==='TEST'?'STAMPEE 모집 1건 시험 결제':'STAMPEE 모집 1건',orderId:p.orderId,
   successUrl:p.successUrl,failUrl:p.failUrl
 }};
}
const serialize=(ref:ReturnInfo)=>JSON.stringify({id:ref.id,orderId:ref.orderId,mode:ref.mode,amount:ref.amount});
export function remember(store:ReturnStore,ref:ReturnInfo){
 store.setItem(pending,serialize(ref));
}
export function forget(store:ReturnStore,ref:ReturnInfo){
 if(store.getItem(pending)===serialize(ref))store.removeItem(pending);
}

export function takeReturn(store:ReturnStore,path:string,query:URLSearchParams){
 const raw=store.getItem(pending);
 if(!raw)return null;
 store.removeItem(pending); // Also discard corrupt or mismatched returns.
 let ref:ReturnInfo;
 try{ref=JSON.parse(raw)}catch{return null}
 if(!ref||!uuid.test(ref.id)||typeof ref.orderId!=='string'||!ref.orderId.startsWith('ST_')||!uuid.test(ref.orderId.slice(3))||
    !Number.isSafeInteger(ref.amount)||ref.amount<=0||!['TEST','PRODUCTION'].includes(ref.mode))return null;
 const orderIds=query.getAll('orderId');
 // A cardholder closing the payment window can redirect without an orderId.
 if(path==='/checkout/fail'&&(orderIds.length===0||orderIds.length===1&&orderIds[0]===ref.orderId)){
   return {ref,cancelled:query.get('code')==='PAY_PROCESS_CANCELED',confirmation:null};
 }
 const keys=query.getAll('paymentKey'),amounts=query.getAll('amount');
 if(path!=='/checkout/success'||orderIds.length!==1||orderIds[0]!==ref.orderId||
   keys.length!==1||!/^[A-Za-z0-9_-]{6,200}$/.test(keys[0])||
   amounts.length!==1||amounts[0]!==String(ref.amount)||query.has('code'))return null;
 return {ref,cancelled:false,confirmation:{orderId:ref.orderId,paymentKey:keys[0],amount:ref.amount}};
}
