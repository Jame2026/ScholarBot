import type { IngestionRun, IngestionRunDetail } from '@scholarbot/api-client';

import { ADMIN_CACHE_TAGS, requireServerApiClient } from '@/server/api';
import { toApiListParams, type IngestionListQuery } from '@/shared/lib/filters';

/** Server-side ingestion-run queries. */

export interface IngestionRunsPage {
  runs: IngestionRun[];
  total: number;
  totalPages: number;
  page: number;
  perPage: number;
}

export async function listIngestionRuns(query: IngestionListQuery): Promise<IngestionRunsPage> {
  const { client } = await requireServerApiClient([ADMIN_CACHE_TAGS.ingestion]);
  const response = await client.admin.ingestionRuns.list(toApiListParams(query));
  return {
    runs: response.data,
    total: response.meta.total,
    totalPages: Math.max(1, response.meta.total_pages),
    page: response.meta.page,
    perPage: response.meta.per_page,
  };
}

/** Returns `null` for a 404 so the route can call `notFound()`. */
export async function getIngestionRun(runId: string): Promise<IngestionRunDetail | null> {
  const { client } = await requireServerApiClient([ADMIN_CACHE_TAGS.ingestion]);
  try {
    return await client.admin.ingestionRuns.get(runId);
  } catch (error) {
    if (isNotFoundError(error)) {
      return null;
    }
    throw error;
  }
}

function isNotFoundError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false;
  }
  const candidate = error as { status?: unknown; code?: unknown };
  return candidate.status === 404 || candidate.code === 'not_found';
}
