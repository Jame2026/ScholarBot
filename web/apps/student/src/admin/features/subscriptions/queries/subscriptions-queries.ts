import type { AdminSubscription } from '@scholarbot/api-client';

import { ADMIN_CACHE_TAGS, requireServerApiClient } from '@admin/server/api';
import { toApiListParams, type SubscriptionListQuery } from '@admin/shared/lib/filters';

/** Server-side subscription queries (read in Server Components via the BFF). */

export interface SubscriptionsPage {
  subscriptions: AdminSubscription[];
  total: number;
  totalPages: number;
  page: number;
  perPage: number;
}

export async function listSubscriptions(
  query: SubscriptionListQuery,
): Promise<SubscriptionsPage> {
  const { client } = await requireServerApiClient([ADMIN_CACHE_TAGS.subscriptions]);
  const response = await client.admin.subscriptions.list(toApiListParams(query));
  return {
    subscriptions: response.data,
    total: response.meta.total,
    totalPages: Math.max(1, response.meta.total_pages),
    page: response.meta.page,
    perPage: response.meta.per_page,
  };
}
