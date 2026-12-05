/**
 * Admin: LLM request log and student feedback.
 *
 * The log is cost/observability data (tokens, latency, prompt version); feedback
 * is the human signal used to grade answer quality. Both are read-only here.
 */

import type { ApiTransport } from '../../core/fetcher'
import type { Id, IntegerString, IsoDateTime, Paginated } from '../../core/wire'
import { adminQuery, type AdminListParams } from './params'

/** One LLM request record. */
export interface LlmRequestLog {
  public_id: Id
  model: string
  prompt_version: string
  tokens_in: number
  tokens_out: number
  cost_minor: IntegerString
  currency: 'USD'
  latency_ms: number
  status: 'succeeded' | 'failed'
  created_at: IsoDateTime
}

/** A student's feedback on a tutor answer. */
export interface FeedbackRow {
  public_id: Id
  message_id: Id
  user_id: Id
  user_name: string
  rating: 1 | -1
  comment: string | null
  created_at: IsoDateTime
}

/** Admin LLM request log namespace. */
export interface AdminLlmRequestsEndpoints {
  list: (params?: AdminListParams) => Promise<Paginated<LlmRequestLog>>
}

/** Admin feedback namespace. */
export interface AdminFeedbackEndpoints {
  list: (params?: AdminListParams) => Promise<Paginated<FeedbackRow>>
}

/** Build the admin LLM request log endpoints on top of the shared transport. */
export function createAdminLlmRequestsEndpoints(http: ApiTransport): AdminLlmRequestsEndpoints {
  return {
    list: (params) =>
      http.getList<LlmRequestLog>('/admin/llm-requests', { query: adminQuery(params) }),
  }
}

/** Build the admin feedback endpoints on top of the shared transport. */
export function createAdminFeedbackEndpoints(http: ApiTransport): AdminFeedbackEndpoints {
  return {
    list: (params) => http.getList<FeedbackRow>('/admin/feedback', { query: adminQuery(params) }),
  }
}
