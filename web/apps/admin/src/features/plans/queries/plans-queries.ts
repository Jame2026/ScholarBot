import type { Plan } from '@scholarbot/api-client';

import { ADMIN_CACHE_TAGS, requirePublicApiClient } from '@/server/api';

/**
 * Server-side plan catalogue query.
 *
 * Plans are reference data: the same rows the student pricing screen reads, with
 * no per-staff variation. They are fetched through the server API client (never
 * from a component) and tagged so a future editing surface can invalidate them.
 * The list endpoint returns every plan including inactive ones; the page decides
 * how to present that, so the query stays a faithful read.
 */
export async function listPlans(): Promise<Plan[]> {
  const { client } = await requirePublicApiClient([ADMIN_CACHE_TAGS.plans]);
  const plans = await client.plans.list();
  // `days` is the period length; a stable sort keeps the catalogue readable when
  // the backend does not promise an order.
  return plans.slice().sort((a, b) => a.days - b.days || a.code.localeCompare(b.code));
}
