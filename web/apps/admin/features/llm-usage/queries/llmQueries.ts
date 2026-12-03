import type { AdminListParams, FeedbackRow, LlmRequestLog } from '@scholarbot/api-client';

import { ADMIN_CACHE_TAGS, requireServerApiClient } from '@/lib/api-server';
import { toApiListParams, type FeedbackListQuery, type LlmRequestListQuery } from '@/lib/filters';
import { ratingFilterToNumber } from '@/features/llm-usage/types';

/** Server-side LLM usage and feedback queries. */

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
