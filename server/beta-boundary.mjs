import {privateBetaApproved} from './activation.mjs';

// Web and worker must enforce the same reviewed target before connecting.
export function assertBetaRuntime(c){
  if(c.hosted&&c.privateBeta&&!privateBetaApproved(c))
    throw Error('Private enrollment review required');
}

export async function assertBetaDatabase(db,c){
  if(!c.hosted||c.privateBeta)return;
  // Hosted beta.allow is always private. The old audit entry has only a
  // role, and outlives the link even when it expires or is revoked unused.
  const {rowCount}=await db.query(`SELECT 1 FROM auth_links WHERE purpose='private-beta'
    UNION ALL
    SELECT 1 FROM audit_events WHERE action='beta.allow'
      OR (action='beta.signup' AND changes->>'privateBeta'='true')
    LIMIT 1`);
  if(rowCount!==0)throw Error('Private database binding required');
}
