import {readFileSync} from 'node:fs';
import {getCACertificates} from 'node:tls';

// https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt
// Only extend the trust list for connections to Supabase's database endpoints.
// Keep the runtime CA list and pg's default hostname validation intact.
export function databaseTLS(url,ssl){
  if(ssl!=='verify-full')return false;
  const host=new URL(url).hostname;
  if(!/^(?:[a-z0-9-]+\.pooler\.supabase\.com|db\.[a-z0-9]+\.supabase\.co)$/.test(host))
    return {rejectUnauthorized:true};
  const root=readFileSync(new URL('./certs/supabase-root-2021.pem',import.meta.url),'utf8');
  return {rejectUnauthorized:true,servername:host,ca:[...getCACertificates('default'),root]};
}

// Do not emit raw provider messages, stacks, user identifiers or connection strings.
const codes=new Set([
  'SELF_SIGNED_CERT_IN_CHAIN','UNABLE_TO_VERIFY_LEAF_SIGNATURE','UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
  'ERR_TLS_CERT_ALTNAME_INVALID','CERT_HAS_EXPIRED','ECONNREFUSED','ETIMEDOUT','ECONNRESET','ENOTFOUND',
  'EAI_AGAIN','ENETUNREACH','ENOENT','28P01','28000','42501','3D000','42P01','42703','53300','XX000','08P01'
]);
export function failureKind(error){
  if(codes.has(error?.code))return error.code;
  const msg=String(error?.message??'');
  if(msg==='Auth admin access unavailable')return 'auth_admin_access';
  if(msg==='Auth configuration incomplete or policies pending')return 'auth_target';
  if(msg==='Private STAMPY database grants and RLS required')return 'auth_isolation';
  if(msg==='Staging sender configuration invalid')return 'auth_sender';
  if(msg==='Invalid membership-only runtime')return 'auth_runtime';
  if(msg.startsWith('Migration checksum changed:'))return 'schema_checksum';
  if(msg==='Unexpected migration in database')return 'schema_unexpected';
  if(msg.startsWith('Pending migration:'))return 'schema_incomplete';
  if(msg==='Database environment mismatch')return 'schema_environment';
  if(msg==='HTTPS same-origin required')return 'origin';
  if(/timeout|timed out/i.test(msg))return 'timeout';
  if(/tenant or user not found/i.test(msg))return 'pooler_target';
  return 'other';
}
