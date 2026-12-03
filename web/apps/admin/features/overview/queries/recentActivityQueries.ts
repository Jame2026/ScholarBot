import type { AdminOrder, IngestionRun } from '@scholarbot/api-client';

import { ADMIN_CACHE_TAGS, requireServerApiClient } from '@/lib/api-server';
import { RECENT_ACTIVITY_LIMIT, type RecentActivity } from '@/features/overview/types';

/** Recent orders and ingestion runs for the overview "activity" blocks. */
export async function getRecentActivity(): Promise<RecentActivity> {
  const { client } = await requireServerApiClient([ADMIN_CACHE_TAGS.overview]);

  const [orders, runs] = await Promise.all([
    client.admin.orders
      .list({ page: 1, per_page: RECENT_ACTIVITY_LIMIT, sort: 'created_at', direction: 'desc' })
      .then((response) => response.data as AdminOrder[])
      .catch(() => [] as AdminOrder[]),
    client.admin.ingestionRuns
      .list({ page: 1, per_page: RECENT_ACTIVITY_LIMIT, sort: 'started_at', direction: 'desc' })
      .then((response) => response.data as IngestionRun[])
      .catch(() => [] as IngestionRun[]),
  ]);

  return { orders, runs };
}
