// Only reviewed releases can enable a capability in a particular environment.
// A key, a database setting or a client flag never constitutes approval.
export const approvals=Object.freeze({
  identity:false,signup:false,email:false,transactions:false,publicImages:false,evidence:false,social:false,registry:false,
  payment:false,indexing:false,tracking:false,monitoring:false
});

// Populate only in a separately approved release. References are non-secret
// review records, never environment switches or user-provided request data.
const releases=Object.freeze({staging:null,production:null});
const evidence=ref=>typeof ref==='string'&&/^[A-Za-z0-9][A-Za-z0-9._/-]{3,99}$/.test(ref);
export function reviewedAuth(c,capability,review){
  if(!c.hosted||!['staging','production'].includes(c.mode)||!review||review.mode!==c.mode||
    !c.target||!['origin','project','database','sender'].every(k=>c.target[k]&&review[k]===c.target[k])||
    !['isolation','directSignupBlocked','domain','identity','email'].every(k=>evidence(review[k])))return false;
  if(capability==='identity'||capability==='email')return true;
  return capability==='signup'&&evidence(review.signup)&&evidence(review.mailReceipt)&&evidence(review.legal)
    &&(c.mode==='staging'||evidence(review.publicMail))
    &&review.signup!==review.identity&&review.signup!==review.email
    &&['privacy','service','marketing'].every(k=>/^[\w-]{1,40}$/.test(review.versions?.[k]??''));
}
export function authorized(c,capability){
  if(['identity','signup','email'].includes(capability))return reviewedAuth(c,capability,releases[c.mode]);
  return c.hosted && Object.hasOwn(approvals,capability) && approvals[capability]===c.mode;
}
export function reviewedVersions(c){
  return authorized(c,'signup')?releases[c.mode].versions:null;
}
// Pre-publication tests and all staging mail must be explicitly addressed.
export function permittedRecipient(c,e,address){
  if(!c.hosted)return c.mode==='test';
  if(!authorized(c,'email')||!address||/\.(?:test|invalid|example|localhost)$/i.test(address))return false;
  if(c.mode==='production'&&authorized(c,'signup')&&
      evidence(releases.production.publicMail))return true;
  return (e.AUTH_TEST_RECIPIENTS||'').split(',').some(v=>v.trim().toLowerCase()===address);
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
