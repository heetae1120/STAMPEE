import {issueVoucher,checkVoucherReplay} from './vouchers.mjs';
import { randomUUID } from 'node:crypto';
import { audit, notify, one } from './records.mjs';
import { reviewer } from './campaigns.mjs';
import { can, requirePermission } from './admin-permissions.mjs';
import { choice, integer, invalid, requireThat, text, uuid, yes } from './validation.mjs';

// Reward core: the catalog, inventory and redemptions write real stamp_ledger rows. A redemption debits the
// ledger and reserves stock in one transaction; cancelling or rejecting it writes exactly one refund row and
// releases the stock. Fulfilled redemptions are final. Nothing here edits or deletes ledger rows.

export function idempotencyKey(value, field = 'idempotencyKey') {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{8,80}$/.test(value)) invalid(field, '요청 식별 키가 필요해요.');
  return value;
}
// Serialize retries before checking the unique key, even across different
// wallet or inventory targets. PGlite already runs one transaction at a time.
export async function lockAdjustment(tx,kind,key){
  if(tx.native)await tx.query('SELECT pg_advisory_xact_lock(hashtext($1))',['reward:'+kind+':'+key]);
}
function visible({id,account_id,item_id,item_name,cost,status,decision_note,created_at,updated_at}){
  return {id,account_id,item_id,item_name,cost,status,decision_note,created_at,updated_at};
}
export async function balance(tx, account) {
  return (await one(tx, 'SELECT COALESCE(sum(amount),0)::int AS n FROM stamp_ledger WHERE account_id=$1', [account])).n;
}
// Optional platform switch; added by migration 007. Until then redemptions follow each item's active flag.
export const rewardConfig = { redemptionEnabled: async () => true, lowStock: async () => 3 };

async function moveStock(tx, item, delta, kind, reason, actor, redemption = null, key = null) {
  const row = (await tx.query('UPDATE reward_items SET stock=stock+$2 WHERE id=$1 AND stock+$2>=0 RETURNING stock', [item, delta])).rows[0];
  requireThat(row, '재고가 부족해요.', 409, 'OUT_OF_STOCK');
  await tx.query(`INSERT INTO reward_stock_movements(item_id,delta,kind,reason,actor_id,redemption_id,idempotency_key)
    VALUES($1,$2,$3,$4,$5,$6,$7)`, [item, delta, kind, reason, actor, redemption, key]);
  return row.stock;
}

export async function catalog(tx, actor, versioned = false) {
  reviewer(actor);
  const items = (await tx.query(`SELECT i.id,i.name,i.description,i.digital,i.cost,i.stock,i.per_account_limit,i.version,
      (SELECT count(*)::int FROM reward_redemptions r WHERE r.item_id=i.id AND r.account_id=$1 AND r.status IN ('requested','fulfilled')) AS redeemed
    FROM reward_items i WHERE i.active ORDER BY i.cost, i.id`, [actor.id])).rows;
  // Preserve the public shape for existing non-digital catalog records.
  for(const item of items){
    if(!item.digital)delete item.digital;
    if(!versioned)delete item.version;
  }
  return { items, balance: await balance(tx, actor.id), enabled: await rewardConfig.redemptionEnabled(tx) };
}
import {conversion} from './measurement.mjs';
export async function redeem(tx, actor, itemId, b) {
  reviewer(actor);
  const key = idempotencyKey(b.idempotencyKey);
  // Wallet lock first: concurrent redemptions by one reviewer are serialized before the balance check.
  await one(tx, 'SELECT account_id FROM stamp_wallets WHERE account_id=$1 FOR UPDATE', [actor.id]);
  const replay = (await tx.query('SELECT * FROM reward_redemptions WHERE account_id=$1 AND idempotency_key=$2', [actor.id, key])).rows[0];
  if (replay) {
    requireThat(replay.item_id===itemId&&(b.expectedCost===undefined||replay.cost===b.expectedCost)&&
      (b.expectedVersion===undefined||replay.item_version===b.expectedVersion),
      '같은 요청 키로 상품이나 신청 조건을 바꿀 수 없어요.',409,'IDEMPOTENCY_MISMATCH');
    return visible(replay);
  }
  requireThat(await rewardConfig.redemptionEnabled(tx), '지금은 리워드 교환을 잠시 멈췄어요.', 409, 'REDEMPTION_PAUSED');
  const item = (await tx.query('SELECT * FROM reward_items WHERE id=$1 FOR UPDATE', [itemId])).rows[0];
  requireThat(item?.active, '교환할 수 없는 상품이에요.', 404, 'NOT_FOUND');
  if (b.expectedCost !== undefined) requireThat(b.expectedCost === item.cost, '상품 가격이 바뀌었어요. 다시 확인해 주세요.', 409, 'VERSION_CONFLICT');
  if (b.expectedVersion !== undefined) requireThat(b.expectedVersion === item.version,
    '상품 정보가 바뀌었어요. 최신 상품을 확인하고 다시 신청해 주세요.', 409, 'VERSION_CONFLICT');
  if (item.per_account_limit) {
    const { n } = await one(tx, `SELECT count(*)::int AS n FROM reward_redemptions WHERE account_id=$1 AND item_id=$2
      AND status IN ('requested','fulfilled')`, [actor.id, itemId]);
    requireThat(n < item.per_account_limit, '이 상품의 교환 한도를 모두 사용했어요.', 409, 'LIMIT_REACHED');
  }
  requireThat(item.stock > 0, '재고가 부족해요.', 409, 'OUT_OF_STOCK');
  requireThat(await balance(tx, actor.id) >= item.cost, '스탬프가 부족해요.', 409, 'INSUFFICIENT_BALANCE');
  const id = randomUUID(), debit = randomUUID();
  await tx.query('INSERT INTO stamp_ledger(id,account_id,amount,reason) VALUES($1,$2,$3,$4)', [debit, actor.id, -item.cost, '리워드 교환 · ' + item.name]);
  // unit_cost is an internal snapshot so later cost changes do not rewrite past redemptions.
  const row = await one(tx, `INSERT INTO reward_redemptions(id,account_id,item_id,item_name,cost,idempotency_key,debit_entry_id,unit_cost,digital,supplier,payer,item_version)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id,account_id,item_id,item_name,cost,status,decision_note,created_at,updated_at`,
    [id, actor.id, item.id, item.name, item.cost, key, debit, item.unit_cost ?? null,item.digital,item.supplier,item.payer,item.version]);
  await moveStock(tx, item.id, -1, 'redemption', '리워드 교환', actor.id, id);
  await conversion(tx,actor.id,'reward_redemption_complete',{key:id,product:item.id});
  await notify(tx,actor.id,'reward_requested',id,'리워드 교환 신청이 접수됐어요.','reward:'+id+':requested');
  await audit(tx, actor.id, null, 'reward.redeem', id, '리워드 교환 신청', { item: item.id, cost: item.cost });
  return row;
}
export async function myRedemptions(tx, actor, query) {
  reviewer(actor);
  const id=query?.has('id')?uuid(query.get('id')):null;
  const after=query?.has('after')?uuid(query.get('after'),'after'):null;
  const rows=(await tx.query(`SELECT id,item_id,item_name,cost,status,decision_note,created_at,updated_at,digital,
    (SELECT expires_on::text FROM reward_vouchers WHERE redemption_id=r.id) AS expires_on,
    (SELECT expires_on<(now() AT TIME ZONE 'Asia/Seoul')::date FROM reward_vouchers WHERE redemption_id=r.id) AS expired,
    (SELECT used_at FROM reward_vouchers WHERE redemption_id=r.id) AS used_at FROM reward_redemptions r
    WHERE account_id=$1 AND ($2::uuid IS NULL OR r.id=$2)
    AND ($3::uuid IS NULL OR (r.created_at,r.id)<(SELECT created_at,id FROM reward_redemptions
      WHERE id=$3 AND account_id=$1))
    ORDER BY created_at DESC, id DESC LIMIT 101`,[actor.id,id,id?null:after])).rows;
  requireThat(!id||rows.length,'교환 내역을 찾을 수 없어요.',404,'NOT_FOUND');
  const next=rows.length>100?rows[99].id:null;
  return query?.get('paged')==='1'?{rows:rows.slice(0,100),next}:rows.slice(0,100);
}

async function closeRedemption(tx, actor, id, status, note, voucher, expires) {
  const r = (await tx.query('SELECT * FROM reward_redemptions WHERE id=$1 FOR UPDATE', [uuid(id)])).rows[0];
  requireThat(r, '교환 내역을 찾을 수 없어요.', 404, 'NOT_FOUND');
  // Use the database UUID spelling throughout issuance, notices and audit records.
  id = r.id;
  if (r.status === status) {
    if(r.digital&&status==='fulfilled')await checkVoucherReplay(tx,id,voucher,expires);
    else requireThat(!voucher&&r.decision_note===note,'이미 다른 내용으로 처리된 교환이에요.',409,'IDEMPOTENCY_MISMATCH');
    return visible(r);
  }
  requireThat(r.status === 'requested', '이미 처리된 교환이에요.', 409, 'INVALID_STATE');
  if(r.digital && status==='fulfilled'){
    await issueVoucher(tx,id,voucher,expires);
    note='디지털 쿠폰 지급';
  }else requireThat(!voucher,'쿠폰 지급 대상을 확인해 주세요.',422,'VOUCHER');
  let refund = null;
  if (status !== 'fulfilled') {
    refund = randomUUID();
    await one(tx, 'SELECT account_id FROM stamp_wallets WHERE account_id=$1 FOR UPDATE', [r.account_id]);
    await tx.query('INSERT INTO stamp_ledger(id,account_id,amount,reason) VALUES($1,$2,$3,$4)',
      [refund, r.account_id, r.cost, (status === 'cancelled' ? '리워드 교환 취소 환급 · ' : '리워드 교환 반려 환급 · ') + r.item_name]);
    await moveStock(tx, r.item_id, 1, 'release', status === 'cancelled' ? '교환 취소' : '교환 반려', actor.id, r.id);
  }
  const row = await one(tx, `UPDATE reward_redemptions SET status=$2, refund_entry_id=$3, decided_by=$4, decision_note=$5, updated_at=now()
    WHERE id=$1 RETURNING *`, [id, status, refund, actor.id, note]);
  await audit(tx, actor.id, null, 'reward.' + status, id, note || status, { cost: r.cost, refunded: !!refund });
  const message=status==='cancelled'?'교환을 취소해 스탬프를 돌려드렸어요.':
    status==='fulfilled'?'교환이 완료됐어요.':'교환이 반려되어 스탬프를 돌려드렸어요.';
  await notify(tx,row.account_id,'reward_'+status,id,row.item_name+' · '+message,'reward:'+id+':'+status);
  return visible(row);
}
export async function cancelOwnRedemption(tx, actor, id) {
  reviewer(actor);
  await one(tx, 'SELECT id FROM reward_redemptions WHERE id=$1 AND account_id=$2', [uuid(id), actor.id]);
  return closeRedemption(tx, actor, id, 'cancelled', '리뷰어 취소');
}
export async function decideRedemption(tx, actor, id, action, b) {
  requirePermission(actor, 'reward.fulfill');
  const status = choice(action, 'action', ['fulfilled', 'rejected']);
  const note = text(b.reason, 'reason', 500, status === 'rejected');
  return closeRedemption(tx,actor,id,status,note,b.voucher,b.expires);
}

export async function adminRewards(tx, actor, query) {
  requirePermission(actor, 'reward.read');
  const status = query.get('status') || 'requested';
  choice(status, 'status', ['requested', 'fulfilled', 'cancelled', 'rejected', 'all']);
  const id=query.has('id')?uuid(query.get('id')):null;
  const after=query.has('after')?uuid(query.get('after'),'after'):null;
  const lowStock=await rewardConfig.lowStock(tx);
  const items = (await tx.query(`SELECT i.*,
      (SELECT count(*)::int FROM reward_redemptions r WHERE r.item_id=i.id AND r.status='requested') AS reserved,
      (SELECT count(*)::int FROM reward_redemptions r WHERE r.item_id=i.id AND r.status='fulfilled') AS fulfilled,
      (SELECT COALESCE(sum(delta),0)::int FROM reward_stock_movements m WHERE m.item_id=i.id) AS movement_total
    FROM reward_items i ORDER BY i.active DESC, i.cost, i.id`)).rows;
  // Unit cost is internal operating data: only people with cost.read see it.
  if (!can(actor, 'cost.read')) for (const item of items) delete item.unit_cost;
  const redemptions = (await tx.query(`SELECT r.id,r.digital,r.supplier,r.payer,(SELECT expires_on::text FROM reward_vouchers WHERE redemption_id=r.id) AS expires_on,
    (SELECT expires_on<(now() AT TIME ZONE 'Asia/Seoul')::date FROM reward_vouchers WHERE redemption_id=r.id) AS expired,
    (SELECT used_at FROM reward_vouchers WHERE redemption_id=r.id) AS used_at,r.account_id,u.nickname,r.item_id,r.item_name,r.cost,r.status,r.decision_note,r.created_at,r.updated_at
    FROM reward_redemptions r JOIN accounts u ON u.id=r.account_id WHERE ($1='all' OR r.status=$1) AND ($2::uuid IS NULL OR r.id=$2)
    AND ($3::uuid IS NULL OR (r.created_at,r.id)>(SELECT created_at,id FROM reward_redemptions WHERE id=$3))
    ORDER BY r.created_at, r.id LIMIT 201`, [status,id,id?null:after])).rows;
  const next=redemptions.length>200?redemptions[199].id:null;
  const budget=can(actor,'cost.read')?(await tx.query(`WITH k AS (
    SELECT date_trunc('month',now() AT TIME ZONE 'Asia/Seoul')::date AS month)
    SELECT (amount-coalesce((SELECT sum(r.unit_cost) FROM reward_redemptions r
      WHERE r.status IN ('requested','fulfilled') AND date_trunc('month',r.created_at AT TIME ZONE 'Asia/Seoul')::date=k.month),0)
      -coalesce((SELECT sum(o.amount) FROM operational_cost_records o WHERE o.month=k.month AND o.payer='stampy'),0))::float8 AS remaining
    FROM k JOIN reward_budgets USING(month)`)).rows[0]:undefined;
  return { items, redemptions:redemptions.slice(0,200), next, status, budget, lowStock };
}
export async function stockHistory(tx, actor, item) {
  requirePermission(actor, 'reward.read');
  return (await tx.query(`SELECT id,delta,kind,reason,actor_id,redemption_id,created_at FROM reward_stock_movements
    WHERE item_id=$1 ORDER BY created_at DESC, id LIMIT 200`, [item])).rows;
}
function itemFields(b) {
  return { name: text(b.name, 'name', 80), description: text(b.description ?? '', 'description', 500, false),
    cost: integer(b.cost, 'cost', 1, 100000), limit: b.perAccountLimit == null ? null : integer(b.perAccountLimit, 'perAccountLimit', 1, 100),
    active: yes(b.active, 'active'),
    unitCost: b.unitCost === undefined ? undefined : b.unitCost === null ? null : integer(b.unitCost, 'unitCost', 0, 10000000) };
}
export async function saveRewardItem(tx, actor, b, id) {
  requirePermission(actor, 'reward.manage');
  const f = itemFields(b);
  if (f.unitCost !== undefined) requirePermission(actor, 'cost.manage');
  const digital=b.digital===undefined?false:yes(b.digital,'digital');
  if(digital)requireThat(tx.vault,'회원 인증 환경이 필요합니다.',403,'AUTH_REQUIRED');
  const supplier=text(b.supplier,'supplier',60,digital),payer=text(b.payer,'payer',60,digital);
  let row;
  if (!id) {
    const key = text(b.id, 'id', 60);
    if (!/^[a-z0-9-]{2,60}$/.test(key)) invalid('id', '영문 소문자, 숫자, 하이픈으로 입력해 주세요.');
    row = (await tx.query(`INSERT INTO reward_items(id,name,description,cost,per_account_limit,active,created_by,unit_cost,digital,supplier,payer)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) ON CONFLICT(id) DO NOTHING RETURNING *`,
      [key, f.name, f.description, f.cost, f.limit, f.active, actor.id, f.unitCost ?? null,digital,supplier,payer])).rows[0];
    requireThat(row, '이미 있는 상품 ID예요.', 409, 'DUPLICATE');
  } else {
    const old = await one(tx, 'SELECT * FROM reward_items WHERE id=$1 FOR UPDATE', [id]);
    requireThat(b.version === old.version, '다른 담당자가 먼저 수정했어요. 새로고침해 주세요.', 409, 'VERSION_CONFLICT');
    requireThat(b.digital===undefined||old.digital===digital,'인도 방식 변경 시 새 상품을 등록해 주세요.',409,'INVALID_STATE');
    // Price changes apply to new redemptions only; existing ones keep the cost recorded at request time.
    row = await one(tx, `UPDATE reward_items SET name=$2,description=$3,cost=$4,per_account_limit=$5,active=$6,version=version+1,
      unit_cost=CASE WHEN $7 THEN $8::int ELSE unit_cost END,supplier=$9,payer=$10 WHERE id=$1 RETURNING *`,
      [id, f.name, f.description, f.cost, f.limit, f.active, f.unitCost !== undefined, f.unitCost ?? null,b.digital===undefined?old.supplier:supplier,b.digital===undefined?old.payer:payer]);
  }
  await audit(tx, actor.id, null, id ? 'reward.item.update' : 'reward.item.create', row.id, text(b.reason ?? '리워드 상품 저장', 'reason', 500),
    { cost: row.cost, active: row.active, ...(f.unitCost !== undefined ? { unitCost: row.unit_cost } : {}) });
  if (!can(actor, 'cost.read')) delete row.unit_cost;
  return row;
}
export async function adjustStock(tx, actor, id, b) {
  requirePermission(actor, 'reward.inventory');
  const key = idempotencyKey(b.idempotencyKey);
  const reason = text(b.reason, 'reason', 500);
  await lockAdjustment(tx,'stock',key);
  const replay = (await tx.query('SELECT * FROM reward_stock_movements WHERE idempotency_key=$1', [key])).rows[0];
  if (replay) {
    requireThat(replay.item_id === id && replay.delta === b.delta && replay.reason === reason && replay.actor_id === actor.id, '같은 요청 키로 다른 재고 조정을 할 수 없어요.', 409, 'IDEMPOTENCY_MISMATCH');
    return { replayed: true, stock: (await one(tx, 'SELECT stock FROM reward_items WHERE id=$1', [id])).stock };
  }
  await one(tx, 'SELECT id FROM reward_items WHERE id=$1 FOR UPDATE', [id]);
  const delta = integer(b.delta, 'delta', -10000, 10000);
  requireThat(delta !== 0, '조정 수량이 0일 수 없어요.', 422, 'VALIDATION');
  const stock = await moveStock(tx, id, delta, 'adjustment', reason, actor.id, null, key);
  await audit(tx, actor.id, null, 'reward.stock', id, reason, { delta, stock });
  return { replayed: false, stock };
}
