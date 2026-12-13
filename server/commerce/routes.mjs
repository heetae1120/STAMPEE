import {quote} from './pricing.mjs';
import {catalog,edit,history,sample} from './catalog.mjs';
export function commerceRoutes(route){
  route('GET',/^\/business\/commerce\/catalog$/,catalog);
  route('POST',/^\/business\/commerce\/quote$/,quote);
  const admin=(method,path,permission,fn)=>route(method,new RegExp('^/admin/console/commerce/'+path+'$'),fn,true,permission);
  admin('GET','catalog','commerce.manage',history);
  admin('POST','catalog','commerce.manage',edit);
  admin('POST','samples','commerce.manage',sample);
}
