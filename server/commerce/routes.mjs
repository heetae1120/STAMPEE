import {requestRefund,decide,response,evidence,policy} from './refunds.mjs';
import {publish} from './publication.mjs';
import {checkout,confirm,recover} from './payments.mjs';
import {createOrder,cancel,orders} from './orders.mjs';
import {quote} from './pricing.mjs';
import {catalog,edit,history,sample} from './catalog.mjs';
export function commerceRoutes(route){
  route('GET',/^\/business\/commerce\/catalog$/,catalog);
  route('POST',/^\/business\/commerce\/quote$/,quote);
  route('POST',/^\/business\/commerce\/orders$/,createOrder);
  route('GET',/^\/business\/commerce\/orders(?:\/([^/]+))?$/,orders);
  route('POST',/^\/business\/commerce\/orders\/([^/]+)\/cancel$/,cancel);
  route('POST',/^\/business\/commerce\/orders\/([^/]+)\/checkout$/,checkout);
  route('POST',/^\/business\/commerce\/confirm$/,confirm);
  route('POST',/^\/business\/commerce\/orders\/([^/]+)\/recover$/,recover);
  route('POST',/^\/business\/commerce\/orders\/([^/]+)\/publish$/,publish);
  route('POST',/^\/business\/commerce\/orders\/([^/]+)\/refunds$/,requestRefund);
  route('POST',/^\/business\/commerce\/orders\/([^/]+)\/evidence$/,evidence);
  const admin=(method,path,permission,fn)=>route(method,new RegExp('^/admin/console/commerce/'+path+'$'),fn,true,permission);
  admin('GET','orders(?:/([^/]+))?','finance.read',orders);
  admin('POST','orders/([^/]+)/recover','finance.reconcile',recover);
  admin('POST','orders/([^/]+)/refunds/([^/]+)','refund.review',decide);
  admin('POST','orders/([^/]+)/shortfall','refund.review',response);
  admin('POST','orders/([^/]+)/evidence','finance.read',evidence);
  admin('POST','policy','commerce.manage',policy);
  admin('GET','catalog','commerce.manage',history);
  admin('POST','catalog','commerce.manage',edit);
  admin('POST','samples','commerce.manage',sample);
}
