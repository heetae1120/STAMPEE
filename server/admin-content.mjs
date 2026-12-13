import {randomUUID} from 'node:crypto';
import {metadata} from './editorial.mjs';
import {enqueue} from './queue.mjs';
import { audit, one } from './records.mjs';
import { requirePermission } from './admin-permissions.mjs';
import { inboxConfig } from './admin-inbox.mjs';
import { rewardConfig } from './rewards.mjs';
import { LOW_STOCK } from './admin-extensions.mjs';
import { choice, date, integer, invalid, requireThat, text, uuid, yes } from './validation.mjs';

// ---- Platform settings: only these keys exist, each with a type and range. No free-form configuration. ----
export const SETTINGS = {
  'pause.signup':{label:'신규 가입 중지',type:'boolean'},
  'pause.orders':{label:'신규 주문 중지',type:'boolean'},
  'pause.recruitment':{label:'새 모집 공개·신청 중지',type:'boolean'},
  'pause.payment':{label:'신규 결제 중지',type:'boolean'},
  'pause.tracking':{label:'선택 분석 중지',type:'boolean'},
  'pause.maintenance':{label:'점검 안내 표시',type:'boolean'},
  'inbox.stale_hours': { label: '작업함 오래 대기 기준 (시간)', type: 'integer', min: 1, max: 720 },
  'support.reply_target_hours': { label: '문의 답변 목표 시간 (시간)', type: 'integer', min: 1, max: 720 },
  'reward.redemption_enabled': { label: '리뷰어 리워드 교환 허용', type: 'boolean' },
  'reward.low_stock_threshold': { label: '재고 부족 표시 기준 (개)', type: 'integer', min: 0, max: 1000 },
};
export async function setting(tx, key) {
  const row = (await tx.query('SELECT value FROM platform_settings WHERE key=$1', [key])).rows[0];
  return row?.value;
}
// Wire settings into the modules that read them.
inboxConfig.staleHours = async (tx, kind) =>
  (await setting(tx, ['reviewer_support', 'business_inquiry'].includes(kind) ? 'support.reply_target_hours' : 'inbox.stale_hours')) ?? 48;
rewardConfig.redemptionEnabled = async tx => (await setting(tx, 'reward.redemption_enabled')) !== false;
LOW_STOCK.threshold = async tx => (await setting(tx, 'reward.low_stock_threshold')) ?? 3;

export async function listSettings(tx, actor) {
  requirePermission(actor, 'settings.read');
  const rows = (await tx.query('SELECT key,value,version,updated_by,updated_at FROM platform_settings ORDER BY key')).rows;
  return rows.filter(r => SETTINGS[r.key]).map(r => ({ ...r, ...SETTINGS[r.key] }));
}
export async function settingHistory(tx, actor, key) {
  requirePermission(actor, 'settings.read');
  choice(key, 'key', Object.keys(SETTINGS));
  return (await tx.query('SELECT version,value,reason,actor_id,created_at FROM platform_setting_versions WHERE key=$1 ORDER BY version DESC', [key])).rows;
}
export async function updateSetting(tx, actor, key, b) {
  requirePermission(actor, 'settings.manage');
  const spec = SETTINGS[choice(key, 'key', Object.keys(SETTINGS))];
  const value = spec.type === 'boolean' ? yes(b.value, 'value') : integer(b.value, 'value', spec.min, spec.max);
  const reason = text(b.reason, 'reason', 500);
  const old = await one(tx, 'SELECT * FROM platform_settings WHERE key=$1 FOR UPDATE', [key]);
  requireThat(b.version === old.version, '다른 담당자가 먼저 바꿨어요. 새로고침해 주세요.', 409, 'VERSION_CONFLICT');
  const row = await one(tx, `UPDATE platform_settings SET value=$2, version=version+1, updated_by=$3, updated_at=now()
    WHERE key=$1 RETURNING key,value,version`, [key, JSON.stringify(value), actor.id]);
  await tx.query('INSERT INTO platform_setting_versions(key,version,value,reason,actor_id) VALUES($1,$2,$3,$4,$5)',
    [key, row.version, JSON.stringify(value), reason, actor.id]);
  await audit(tx, actor.id, null, 'settings.update', key, reason, { from: old.value, to: value });
  return row;
}

// ---- CMS: structured plain-text blocks. React renders them as text, and markup is refused on input. ----
const markup = /<\s*\/?\s*[a-z!?]|javascript:|data:text\/html/i;
function plain(value, field, max) {
  const out = text(value, field, max);
  if (markup.test(out)) invalid(field, 'HTML 태그나 스크립트는 쓸 수 없어요. 일반 글로 입력해 주세요.');
  return out;
}
function blocks(value) {
  if (!Array.isArray(value) || !value.length || value.length > 50) invalid('body', '본문 블록을 1~50개 입력해 주세요.');
  return value.map((block, i) => {
    if (!block || typeof block !== 'object') invalid('body');
    const type = choice(block.type, 'body', ['paragraph', 'heading', 'list']);
    if (type === 'list') {
      if (!Array.isArray(block.items) || !block.items.length || block.items.length > 30) invalid('body', (i + 1) + '번째 목록을 확인해 주세요.');
      return { type, items: block.items.map(item => plain(item, 'body', 500)) };
    }
    return { type, text: plain(block.text, 'body', type === 'heading' ? 120 : 3000) };
  });
}
function link(value) {
  if (value == null || value === '') return null;
  const raw = text(value, 'linkUrl', 500);
  if (/^\/(?!\/)[\w\-./?=&%]*$/.test(raw)) return raw;
  let parsed;
  try { parsed = new URL(raw); } catch { invalid('linkUrl'); }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password) invalid('linkUrl', 'HTTPS 주소나 사이트 안 경로(/로 시작)만 쓸 수 있어요.');
  return parsed.href;
}
function entryInput(b) {
  const slug = text(b.slug, 'slug', 80);
  if (!/^[a-z0-9-]{2,80}$/.test(slug)) invalid('slug', '영문 소문자, 숫자, 하이픈으로 입력해 주세요.');
  return { kind: choice(b.kind, 'kind', ['notice', 'faq', 'banner', 'policy','guide']), slug, seo:metadata(b.seo,slug,plain),
    audience: choice(b.audience ?? 'all', 'audience', ['all', 'reviewer', 'business']),
    title: plain(b.title, 'title', 120), body: blocks(b.body), linkUrl: link(b.linkUrl),
    sortOrder: integer(b.sortOrder ?? 0, 'sortOrder', -1000, 1000),
    publishUntil: b.publishUntil ? date(b.publishUntil, 'publishUntil') : null };
}
const snapshot = e => ({ seo:e.seo, publish_until:e.publish_until, kind: e.kind, slug: e.slug, audience: e.audience, title: e.title, body: e.body, link_url: e.link_url, sort_order: e.sort_order });

export async function listEntries(tx, actor, query) {
  requirePermission(actor, 'cms.read');
  const kind = query.get('kind') || '';
  if (kind) choice(kind, 'kind', ['notice', 'faq', 'banner', 'policy','guide']);
  return (await tx.query(`SELECT id,scheduled_for,kind,slug,audience,title,status,version,published_version,published_at,publish_until,sort_order,updated_by,updated_at
    FROM cms_entries WHERE $1='' OR kind=$1 ORDER BY kind, sort_order, updated_at DESC`, [kind])).rows;
}
export async function entryDetail(tx, actor, id) {
  requirePermission(actor, 'cms.read');
  const entry = await one(tx, 'SELECT * FROM cms_entries WHERE id=$1', [uuid(id)]);
  const versions = (await tx.query('SELECT version,actor_id,created_at FROM cms_entry_versions WHERE entry_id=$1 ORDER BY version DESC', [id])).rows;
  return { entry, versions };
}
export async function saveEntry(tx, actor, b, id) {
  requirePermission(actor, 'cms.edit');
  const f = entryInput(b);
  let row;
  if (!id) {
    row = (await tx.query(`INSERT INTO cms_entries(kind,slug,audience,title,body,link_url,sort_order,publish_until,created_by,updated_by)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$9) ON CONFLICT(slug) DO NOTHING RETURNING *`,
      [f.kind, f.slug, f.audience, f.title, JSON.stringify(f.body), f.linkUrl, f.sortOrder, f.publishUntil, actor.id])).rows[0];
    requireThat(row, '이미 쓰는 주소(slug)예요.', 409, 'DUPLICATE');
  } else {
    const old = await one(tx, 'SELECT * FROM cms_entries WHERE id=$1 FOR UPDATE', [uuid(id)]);
    requireThat(b.version === old.version, '다른 담당자가 먼저 수정했어요. 새로고침해 주세요.', 409, 'VERSION_CONFLICT');
    requireThat(old.status !== 'archived', '보관된 콘텐츠는 수정할 수 없어요.', 409, 'INVALID_STATE');
    const taken = (await tx.query('SELECT 1 FROM cms_entries WHERE slug=$1 AND id<>$2', [f.slug, id])).rows.length;
    requireThat(!taken, '이미 쓰는 주소(slug)예요.', 409, 'DUPLICATE');
    // Editing a published entry changes the draft only; visitors keep seeing the published snapshot.
    row = await one(tx, `UPDATE cms_entries SET kind=$2,slug=$3,audience=$4,title=$5,body=$6,link_url=$7,sort_order=$8,publish_until=$9,
      updated_by=$10,updated_at=now(),version=version+1 WHERE id=$1 RETURNING *`,
      [id, f.kind, f.slug, f.audience, f.title, JSON.stringify(f.body), f.linkUrl, f.sortOrder, f.publishUntil, actor.id]);
  }
  row=await one(tx,'UPDATE cms_entries SET seo=$2,scheduled_for=NULL,schedule_id=NULL WHERE id=$1 RETURNING *',[row.id,f.seo]);
  await tx.query('INSERT INTO cms_entry_versions(entry_id,version,snapshot,actor_id) VALUES($1,$2,$3,$4)', [row.id, row.version, snapshot(row), actor.id]);
  await audit(tx, actor.id, null, id ? 'cms.update' : 'cms.create', row.id, row.title, { version: row.version });
  return row;
}
export async function publishEntry(tx, actor, id, action, b) {
  requirePermission(actor, 'cms.publish');
  choice(action, 'action', ['publish', 'unpublish', 'archive']);
  const old = await one(tx, 'SELECT * FROM cms_entries WHERE id=$1 FOR UPDATE', [uuid(id)]);
  requireThat(b.version === old.version, '다른 담당자가 먼저 수정했어요. 새로고침해 주세요.', 409, 'VERSION_CONFLICT');
  requireThat(old.status !== 'archived', '보관된 콘텐츠예요.', 409, 'INVALID_STATE');
  if(action==='publish'&&b.schedule){
    const when=date(b.schedule,'schedule'), key=randomUUID();
    requireThat(Date.parse(when)>Date.now()&&(!old.publish_until||+new Date(old.publish_until)>Date.parse(when)),'예약 시간을 확인해 주세요.',422);
    await enqueue(tx,'cms',key,{actorId:actor.id,id,version:old.version,action,key},when);
    await audit(tx,actor.id,null,'cms.schedule',id,old.title,{when,version:old.version});
    return one(tx,'UPDATE cms_entries SET schedule_id=$2,scheduled_for=$3 WHERE id=$1 RETURNING *',[id,key,when]);
  }
  if(action==='publish')requireThat(!(await tx.query("SELECT 1 FROM cms_entries WHERE published->>'slug'=$1 AND id<>$2",[old.slug,id])).rows.length,'이미 게시된 주소예요.');
  const row = action === 'publish'
    ? await one(tx, `UPDATE cms_entries SET schedule_id=NULL,scheduled_for=NULL,status='published', published=$2, published_version=version, published_at=now() WHERE id=$1 RETURNING *`,
      [id, JSON.stringify(snapshot(old))])
    : await one(tx, `UPDATE cms_entries SET schedule_id=NULL,scheduled_for=NULL,status=$2, published=NULL WHERE id=$1 RETURNING *`, [id, action === 'archive' ? 'archived' : 'draft']);
  await audit(tx, actor.id, null, 'cms.' + action, id, text(b.reason ?? old.title, 'reason', 500), { version: old.version });
  return row;
}
// Public read: published snapshots only, within their display window.
export async function publicContent(tx, query, now) {
  const kind = choice(query.get('kind') ?? 'notice', 'kind', ['notice', 'faq', 'banner', 'policy']);
  const audience = choice(query.get('audience') ?? 'all', 'audience', ['all', 'reviewer', 'business']);
  return (await tx.query(`SELECT id, published AS content, published_at FROM cms_entries
    WHERE status='published' AND published->>'kind'=$1 AND (published->>'audience'='all' OR published->>'audience'=$2)
      AND (CASE WHEN published ? 'publish_until' THEN (published->>'publish_until')::timestamptz ELSE publish_until END IS NULL
        OR CASE WHEN published ? 'publish_until' THEN (published->>'publish_until')::timestamptz ELSE publish_until END>$3) ORDER BY (published->>'sort_order')::int, published_at DESC LIMIT 50`,
    [kind, audience, now])).rows.map(r => ({ id: r.id, publishedAt: r.published_at, ...r.content }));
}
