// Only reviewed releases can enable a capability in a particular environment.
// A key, a database setting or a client flag never constitutes approval.
export const approvals=Object.freeze({
  identity:false,signup:false,email:false,transactions:false,publicImages:false,evidence:false,social:false,registry:false,
  payment:false,indexing:false,tracking:false,monitoring:false
});
export function authorized(c,capability){
  return c.hosted && Object.hasOwn(approvals,capability) && approvals[capability]===c.mode;
}

// A future reviewed release must replace each hold with an evidence reference.
// These are not runtime settings. NULL is a hard stop for every merchant.
export const paymentReview=Object.freeze({
  owner:null,contract:null,officialDocumentation:null,domain:null,testMerchant:null,
  serverAndDatabase:null,authAndStorage:null,pricing:null,refundTerms:null,
  operatorsAndMfa:null,settlement:null,independentReview:null,deployment:null
});
export function paymentApproved(c){
  return c.mode==='production'&&authorized(c,'payment')&&authorized(c,'identity')&&authorized(c,'evidence')
    &&paymentReview.domain===c.origin&&Object.values(paymentReview).every(v=>typeof v==='string'&&v.trim().length>0);
}
