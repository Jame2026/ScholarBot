import type { FeedbackRow } from '@scholarbot/api-client';

import { ADMIN_CACHE_TAGS, requireServerApiClient } from '@admin/server/api';
import { toApiListParams, type FeedbackListQuery } from '@admin/shared/lib/filters';

export interface FeedbackPage {
  feedback: FeedbackRow[];
  total: number;
  totalPages: number;
}

export async function listFeedback(query: FeedbackListQuery): Promise<FeedbackPage> {
  const { client } = await requireServerApiClient([ADMIN_CACHE_TAGS.feedback]);
  const response = await client.admin.feedback.list({ ...toApiListParams(query), rating: query.rating });
  return {
    feedback: response.data,
    total: response.meta.total,
    totalPages: Math.max(1, response.meta.total_pages),
  };
}
