import {privateBetaApproved} from './activation.mjs';

// Web and worker must enforce the same reviewed target before connecting.
export function assertBetaRuntime(c){
  if(c.hosted&&c.privateBeta&&!privateBetaApproved(c))
    throw Error('Private enrollment review required');
}

export async function assertBetaDatabase(db,c){
  if(!c.hosted)return;
  if(c.privateBeta){
    // An operator may bootstrap a clean project. Every participant must
    // originate from an invitation for their own role in this database.
    const {rowCount}=await db.query(`SELECT 1 FROM members m WHERE m.role<>'admin'
      AND NOT EXISTS (SELECT 1 FROM audit_events a WHERE a.actor_id=m.account_id
        AND a.action='beta.signup' AND a.changes->>'privateBeta'='true'
        AND a.changes->>'role'=m.role)
      UNION ALL SELECT 1 FROM social_identities
      UNION ALL SELECT 1 FROM auth_links WHERE purpose='local-beta'
      LIMIT 1`);
    if(rowCount!==0)throw Error('Dedicated invitation database required');
    return;
  }
  // Hosted beta.allow is always private. The old audit entry has only a
  // role, and outlives the link even when it expires or is revoked unused.
  const {rowCount}=await db.query(`SELECT 1 FROM auth_links WHERE purpose='private-beta'
    UNION ALL
    SELECT 1 FROM audit_events WHERE action='beta.allow'
      OR (action='beta.signup' AND changes->>'privateBeta'='true')
    LIMIT 1`);
  if(rowCount!==0)throw Error('Private database binding required');
}
