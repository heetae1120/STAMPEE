import {newestPosts} from '../app/data/related.ts';

// A free-form secondary-use license is not a request to publish the link.
export const linkScope = {
  purpose:'승인 리뷰 링크 공개', channel:'스탬피 체험단 상세',
  conditions:'같은 제품 또는 매장의 연관 콘텐츠에 대표 게시물 링크만 표시 · 철회 또는 만료 시 종료',
};

export async function relatedFor(tx,c,states) {
  // Brand names alone cannot identify a product. Within one organization use the
  // directory IDs and the product field, falling back to the offer for older entries.
  const peers = `WITH source AS (
    SELECT id,kind,category,organization_id,brand_id,venue_id,title,published_at,
      details->>'image' AS image,details->>'benefit' AS benefit,details->>'offer' AS offer,
      details->>'brand' AS brand,details->>'venue' AS venue,details->'visit'->>'address' AS address,
      lower(trim(coalesce(nullif(details->>'offering',''),details->>'offer'))) AS product
    FROM campaigns WHERE state=ANY($2) AND kind=$3
  ), ranked AS (
    SELECT b.id,b.title,b.published_at,b.image,b.benefit,b.offer,
      CASE WHEN a.organization_id=b.organization_id AND a.kind='visit' AND
        (a.venue_id=b.venue_id OR (a.venue_id IS NULL AND b.venue_id IS NULL AND a.venue=b.venue AND a.address=b.address)) THEN 0
      WHEN a.organization_id=b.organization_id AND (a.brand_id=b.brand_id OR
        (a.brand_id IS NULL AND b.brand_id IS NULL AND a.brand=b.brand))
        THEN CASE WHEN a.kind<>'visit' AND a.product<>'' AND a.product=b.product THEN 0 ELSE 1 END
      WHEN a.category=b.category AND a.category<>'other' THEN 2 END AS tier
    FROM source a CROSS JOIN source b WHERE a.id=$1
  )`;
  const items = await tx.query(`${peers}
  SELECT * FROM ranked WHERE id<>$1 AND tier IS NOT NULL ORDER BY tier,published_at DESC NULLS LAST,id LIMIT 6`,
    [c.id,states,c.kind]);
  const reasons = [c.kind==='visit'?'같은 매장':'같은 제품','같은 브랜드','같은 카테고리'];
  const campaigns = items.rows.map(r=>({id:r.id,title:r.title,image:r.image,info:r.benefit||r.offer,reason:reasons[r.tier]}));
  // Reviews across *all* matching campaigns, independent of the six-card limit.
  const posts = await tx.query(`${peers}
    SELECT s.content->>'url' AS url, a.channel, s.submitted_at AS submitted,
      b.title, b.image
    FROM ranked b JOIN applications a ON a.campaign_id=b.id
    JOIN members m ON m.account_id=a.reviewer_id AND m.status='ACTIVE'
    JOIN reviews r ON r.application_id=a.id AND r.status='approved'
    JOIN review_submissions s ON s.review_id=r.id AND s.revision=r.revision
    JOIN LATERAL (SELECT * FROM usage_events WHERE review_id=r.id AND revision=r.revision ORDER BY id DESC LIMIT 1) e
      ON e.allowed AND e.author_id=a.reviewer_id AND e.campaign_id=b.id AND e.expires_at>now()
    WHERE (b.id=$1 OR b.tier=0) AND e.purpose=$4 AND e.channel=$5 AND e.conditions=$6
    ORDER BY s.submitted_at DESC, r.id LIMIT 40`,
    [c.id,states,c.kind,linkScope.purpose,linkScope.channel,linkScope.conditions]);
  return {campaigns,posts:newestPosts(posts.rows)};
}
