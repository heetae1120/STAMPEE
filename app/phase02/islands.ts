// Maps the illustrated treasure-map islands (demo taxonomy) to the development server's campaign categories.
// The island art and names stay; in the local build every count and link comes from GET /campaigns.
import type { CategoryId } from '../api/types';
import { localCampaignMode, type Campaign } from './model';

/** Server categories grouped under each island. Keep home decor separate from general living. */
export const ISLAND_SERVER: Record<CategoryId, string[]> = {
  beauty: ['beauty'],
  food: ['restaurant', 'cafe', 'food'],
  living: ['living'],
  home: ['home'],
  fashion: ['fashion'],
  tech: ['electronics'],
  etc: ['culture', 'experience', 'offline', 'other'],
};

export const islandOf = (category: string): CategoryId =>
  (Object.keys(ISLAND_SERVER) as CategoryId[]).find(id => ISLAND_SERVER[id].includes(category)) ?? 'etc';

/** Link for an island: demo slug on the public site, the matching server category list locally. */
export function islandHref(cat: CategoryId) {
  if (!localCampaignMode) return '/experiences?category=' + cat;
  const list = ISLAND_SERVER[cat];
  return list.length ? '/experiences?category=' + list.join(',') : '/experiences';
}

/** Open campaigns per island. Islands without a server category stay undefined (no badge), never 0 by guess. */
export function islandCounts(rows: Campaign[]) {
  const counts: Partial<Record<CategoryId, number>> = {};
  for (const id of Object.keys(ISLAND_SERVER) as CategoryId[]) if (ISLAND_SERVER[id].length) counts[id] = 0;
  for (const c of rows) if (c.state === 'open') { const id = islandOf(c.category); counts[id] = (counts[id] ?? 0) + 1; }
  return counts;
}
