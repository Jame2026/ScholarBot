import type { AdminLesson, AdminOverview, IngestionRun } from '@scholarbot/api-client';

import { ADMIN_CACHE_TAGS, requireServerApiClient } from '@admin/server/api';

export const REVIEW_QUEUE_LIMIT = 6;

export interface DashboardData {
  overview: AdminOverview;
  drafts: AdminLesson[];
  latestRun: IngestionRun | null;
}

/** One overview call plus the two short lists the dashboard shows inline. */
export async function getDashboard(): Promise<DashboardData> {
  const { client } = await requireServerApiClient([
    ADMIN_CACHE_TAGS.overview,
    ADMIN_CACHE_TAGS.lessons,
    ADMIN_CACHE_TAGS.ingestion,
  ]);
  const [overview, drafts, runs] = await Promise.all([
    client.admin.overview.get(),
    client.admin.lessons.list({ status: 'draft', per_page: REVIEW_QUEUE_LIMIT }),
    client.admin.ingestionRuns.list({ per_page: 1 }),
  ]);
  return { overview, drafts: drafts.data, latestRun: runs.data[0] ?? null };
}
