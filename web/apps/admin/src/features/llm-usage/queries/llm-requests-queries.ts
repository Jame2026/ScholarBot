import type { LlmRequestLog } from '@scholarbot/api-client';

import { ADMIN_CACHE_TAGS, requireServerApiClient } from '@/server/api';
import { toApiListParams, type LlmRequestListQuery } from '@/shared/lib/filters';

/**
 * Server-side LLM request-log query.
 *
 * Reads happen in Server Components through the BFF client: no client fetch, no
 * loading flash, and the bearer token never reaches the browser. Cost arrives as
 * `cost_minor` in USD cents and is rendered by the shared money helper.
 */

export interface LlmRequestsPage {
  requests: LlmRequestLog[];
  total: number;
  totalPages: number;
  page: number;
  perPage: number;
}

export async function listLlmRequests(query: LlmRequestListQuery): Promise<LlmRequestsPage> {
  const { client } = await requireServerApiClient([ADMIN_CACHE_TAGS.llmRequests]);
  const response = await client.admin.llmRequests.list(toApiListParams(query));
  return {
    requests: response.data,
    total: response.meta.total,
    totalPages: Math.max(1, response.meta.total_pages),
    page: response.meta.page,
    perPage: response.meta.per_page,
  };
}
