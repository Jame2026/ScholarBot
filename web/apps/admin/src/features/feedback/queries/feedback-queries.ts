import type { AdminListParams, FeedbackRow } from '@scholarbot/api-client';

import { ADMIN_CACHE_TAGS, requireServerApiClient } from '@/server/api';
import { toApiListParams, type FeedbackListQuery } from '@/shared/lib/filters';
import { ratingFilterToNumber } from '../types';

/** Server-side feedback query. */

/**
 * Feedback list params.
 *
 * `rating` is a feedback-specific filter that the shared `AdminListParams` does not
 * model (it carries the common `page/per_page/q/status/role/sort/direction` set).
 * Extending the type here keeps the value typed at the call site and documents the
 * one extra query parameter the feedback endpoint accepts.
 */
export type FeedbackListParams = AdminListParams & { rating?: 1 | -1 };

export interface FeedbackPage {
  feedback: FeedbackRow[];
  total: number;
  totalPages: number;
  page: number;
  perPage: number;
}

export async function listFeedback(query: FeedbackListQuery): Promise<FeedbackPage> {
  const { client } = await requireServerApiClient([ADMIN_CACHE_TAGS.feedback]);
  const params: FeedbackListParams = toApiListParams(query);
  const rating = ratingFilterToNumber(query.rating);
  if (rating !== null) {
    params.rating = rating;
  }
  const response = await client.admin.feedback.list(params);
  return {
    feedback: response.data,
    total: response.meta.total,
    totalPages: Math.max(1, response.meta.total_pages),
    page: response.meta.page,
    perPage: response.meta.per_page,
  };
}
