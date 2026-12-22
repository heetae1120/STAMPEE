
import { PGlite } from '@electric-sql/pglite';
import { readFile, readdir } from 'node:fs/promises';
import { mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { STICKERS } from '../app/data/catalog.ts';

export const identities = [
  { id: 'rookie', nickname: '신규 리뷰어', role: 'reviewer' },
  { id: 'active', nickname: '활동 중인 리뷰어', role: 'reviewer' },
  { id: 'excellent', nickname: '우수 리뷰어', role: 'reviewer' },
  { id: 'new-business', nickname: '신규 사업자', role: 'business', org: 'new-shop' },
  { id: 'active-business', nickname: '캠페인 진행 사업자', role: 'business', org: 'active-shop' },
  { id: 'operator', nickname: '운영자', role: 'admin' },
];
// Phase 06: development-only admin accounts, one per admin role. The 'operator' account is the bootstrap SUPER_ADMIN.
export const adminIdentities = [
  { id: 'ops-manager', nickname: '운영 총괄 (개발)', role: 'admin', adminRole: 'OPERATIONS_MANAGER' },
  { id: 'campaign-admin', nickname: '캠페인 담당 (개발)', role: 'admin', adminRole: 'CAMPAIGN_MANAGER' },
  { id: 'review-admin', nickname: '리뷰 검수 담당 (개발)', role: 'admin', adminRole: 'REVIEW_MANAGER' },
  { id: 'reward-admin', nickname: '리워드 담당 (개발)', role: 'admin', adminRole: 'REWARD_MANAGER' },
  { id: 'support-admin', nickname: '고객지원 담당 (개발)', role: 'admin', adminRole: 'SUPPORT_MANAGER' },
  { id: 'content-admin', nickname: '콘텐츠 담당 (개발)', role: 'admin', adminRole: 'CONTENT_MANAGER' },
  { id: 'analyst', nickname: '분석 담당 (개발)', role: 'admin', adminRole: 'ANALYST' },
];

export async function openDatabase(location) {
  if (location !== 'memory://') await mkdir(dirname(resolve(location)), { recursive: true });
  const db = await PGlite.create(location);
  try {
    await migrate(db);
    return db;
  } catch (error) {
    await db.close();
    throw error;
  }
}

export async function seed(db) {
  await db.transaction(async tx => {
    await tx.exec("INSERT INTO organizations VALUES ('new-shop','새로운 매장'),('active-shop','개발용 체험 매장') ON CONFLICT DO NOTHING");
    for (const account of identities) {
      await tx.query('INSERT INTO accounts(id,nickname) VALUES($1,$2) ON CONFLICT DO NOTHING', [account.id, account.nickname]);
      await tx.query('INSERT INTO account_roles VALUES($1,$2) ON CONFLICT DO NOTHING', [account.id, account.role]);
      if (account.org) await tx.query('INSERT INTO memberships VALUES($1,$2) ON CONFLICT DO NOTHING', [account.id, account.org]);
      if (account.role === 'reviewer') await tx.query('INSERT INTO stamp_wallets VALUES($1) ON CONFLICT DO NOTHING', [account.id]);
    }
    // seed() also runs against older schemas in the upgrade test; admin roles exist from migration 004.
    const hasAdminRoles = (await tx.query("SELECT to_regclass('admin_role_assignments') IS NOT NULL AS ok")).rows[0].ok;
    for (const account of hasAdminRoles ? adminIdentities : []) {
      const created = await tx.query('INSERT INTO accounts(id,nickname) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING id', [account.id, account.nickname]);
      await tx.query('INSERT INTO account_roles VALUES($1,$2) ON CONFLICT DO NOTHING', [account.id, account.role]);
      // Only a freshly created account receives its default role, so later revocations by a SUPER_ADMIN survive restarts.
      if (created.rows.length) await tx.query('INSERT INTO admin_role_assignments(account_id,role_id) VALUES($1,$2) ON CONFLICT DO NOTHING', [account.id, account.adminRole]);
    }
    // Bootstrap: a database without any SUPER_ADMIN gives the development operator that role.
    const supers = hasAdminRoles ? await tx.query("SELECT 1 FROM admin_role_assignments WHERE role_id='SUPER_ADMIN' LIMIT 1") : { rows: [1] };
    if (!supers.rows.length) await tx.query("INSERT INTO admin_role_assignments(account_id,role_id) VALUES('operator','SUPER_ADMIN') ON CONFLICT DO NOTHING");
    for (const sticker of STICKERS) await tx.query('INSERT INTO sticker_defs VALUES($1) ON CONFLICT DO NOTHING', [sticker.id]);
  });
}

// The readiness probe runs the same history check as startup inside its own
// read-only snapshot. Only migrate() acquires the writer lock and can apply SQL.
export function verifyMigrationHistory(tx){
  return migrationHistory(tx,{through:'~',checkOnly:true});
}
async function migrationHistory(tx,{through,checkOnly}){
  const dir = new URL('./migrations/', import.meta.url);
  const migrations=(await readdir(dir)).filter(file=>/^\d+_.+\.sql$/.test(file)).sort();
  // An older build must not start against a newer or divergent schema.
  if(through==='~'){
    const {rows}=await tx.query('SELECT name FROM schema_migrations');
    if(rows.some(row=>!migrations.includes(row.name)))throw Error('Unexpected migration in database');
  }
  for (const name of migrations) {
    if(name>through) break;
    const sql = await readFile(new URL(name, dir), 'utf8');
    const checksum = createHash('sha256').update(sql).digest('hex');
    const record = (await tx.query('SELECT checksum FROM schema_migrations WHERE name=$1', [name])).rows[0];
    if (record) {
      if (record.checksum !== checksum) throw new Error('Migration checksum changed: ' + name);
      continue;
    }
    if(checkOnly) throw Error('Pending migration: '+name);
    await tx.exec(sql);
    await tx.query('INSERT INTO schema_migrations(name,checksum) VALUES($1,$2)', [name, checksum]);
  }
}

export async function migrate(db,{through='~',checkOnly=false,mode}={}){
  await db.transaction(async tx=>{
    if(tx.native) await tx.query('SELECT pg_advisory_xact_lock(925091)');
    if(!checkOnly) await tx.exec('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())');
    await migrationHistory(tx,{through,checkOnly});
    if(mode){
      if(!checkOnly){
        const created=await tx.query('INSERT INTO runtime_environment(mode) VALUES($1) ON CONFLICT DO NOTHING RETURNING mode',[mode]);
        // Historical migration 002 inserts draft product definitions with no price.
        if(created.rows.length && ['production','staging'].includes(mode)){
          if((await tx.query('SELECT 1 FROM accounts LIMIT 1')).rows.length)throw Error('Require clean initial hosted database');
          await tx.exec('UPDATE service_products SET active=false');
        }
      }
      const binding=(await tx.query('SELECT mode FROM runtime_environment')).rows[0];
      if(binding?.mode!==mode)throw Error('Database environment mismatch');
      if(['production','staging'].includes(mode) && (await tx.query("SELECT 1 FROM accounts WHERE id='operator' UNION ALL SELECT 1 FROM dev_sessions LIMIT 1")).rows.length)
        throw Error('Development data in hosted database');
    }
  });
}
