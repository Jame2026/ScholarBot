import { ADMIN_CACHE_TAGS, requirePublicApiClient } from '@admin/server/api';
import type { CatalogPlan } from '../types';

const TIER_ORDER = ['free', 'pro', 'max'];

/** The same catalogue the student pricing screen reads, cheapest tier first. */
export async function listPlans(): Promise<CatalogPlan[]> {
  const { client } = await requirePublicApiClient([ADMIN_CACHE_TAGS.plans]);
  const plans = await client.get<CatalogPlan[]>('plans');
  const rank = (tier: string) => {
    const index = TIER_ORDER.indexOf(tier);
    return index === -1 ? TIER_ORDER.length : index;
  };
  return plans.slice().sort((a, b) => rank(a.tier) - rank(b.tier) || a.code.localeCompare(b.code));
}
