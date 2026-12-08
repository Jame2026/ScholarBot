import type { LlmRequestLog } from '@scholarbot/api-client';

import { ADMIN_CACHE_TAGS, requireServerApiClient } from '@admin/server/api';
import { toApiListParams, type LlmRequestListQuery } from '@admin/shared/lib/filters';

export interface LlmRequestsPage {
  requests: LlmRequestLog[];
  total: number;
  totalPages: number;
}

export async function listLlmRequests(query: LlmRequestListQuery): Promise<LlmRequestsPage> {
  const { client } = await requireServerApiClient([ADMIN_CACHE_TAGS.llmRequests]);
  const response = await client.admin.llmRequests.list(toApiListParams(query));
  return {
    requests: response.data,
    total: response.meta.total,
    totalPages: Math.max(1, response.meta.total_pages),
  };
}
