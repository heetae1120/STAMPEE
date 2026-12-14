// Only reviewed releases can enable a capability in a particular environment.
// A key, a database setting or a client flag never constitutes approval.
export const approvals=Object.freeze({
  identity:false,signup:false,email:false,transactions:false,publicImages:false,evidence:false,social:false,registry:false,
  payment:false,tracking:false,monitoring:false
});
export function authorized(c,capability){
  return c.hosted && Object.hasOwn(approvals,capability) && approvals[capability]===c.mode;
}
