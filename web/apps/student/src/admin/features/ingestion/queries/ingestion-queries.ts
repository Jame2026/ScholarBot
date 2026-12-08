import type { IngestionRun, IngestionRunDetail } from '@scholarbot/api-client';

import { ADMIN_CACHE_TAGS, requireServerApiClient } from '@admin/server/api';
import { isNotFoundError } from '@admin/shared/lib/errors';
import type { BaseListQuery } from '@admin/shared/lib/filters';

export interface IngestionRunsPage {
  runs: IngestionRun[];
  total: number;
  totalPages: number;
  publishedLessons: number | null;
}

/** Runs for the current page plus the published-lesson count for the KPI row. */
export async function listIngestionRuns(query: BaseListQuery): Promise<IngestionRunsPage> {
  const { client } = await requireServerApiClient([ADMIN_CACHE_TAGS.ingestion]);
  const [response, overview] = await Promise.all([
    client.admin.ingestionRuns.list({ page: query.page, per_page: query.per_page }),
    client.admin.overview.get().catch(() => null),
  ]);
  return {
    runs: response.data,
    total: response.meta.total,
    totalPages: Math.max(1, response.meta.total_pages),
    publishedLessons: overview?.catalog.published_lessons ?? null,
  };
}

/** Returns `null` for a 404 so the route can call `notFound()`. */
export async function getIngestionRun(runId: string): Promise<IngestionRunDetail | null> {
  const { client } = await requireServerApiClient([ADMIN_CACHE_TAGS.ingestion]);
  try {
    const detail = await client.admin.ingestionRuns.get(runId);
    return { run: detail.run, items: detail.items ?? [] };
  } catch (error) {
    if (isNotFoundError(error)) {
      return null;
    }
    throw error;
  }
}
