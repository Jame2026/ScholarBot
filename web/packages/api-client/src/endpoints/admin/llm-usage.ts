/**
 * Admin: LLM request log and student feedback on tutor answers.
 */

import type { ApiTransport } from '../../core/fetcher'
import type { Id, IsoDateTime, Paginated } from '../../core/wire'
import { adminQuery, type AdminListParams } from './params'

export interface LlmRequestLog {
  id: Id
  provider: string
  model: string
  prompt_version: string
  input_tokens: number
  output_tokens: number
  cost_micro_usd: number
  latency_ms: number
  status: 'succeeded' | 'failed' | 'timeout' | 'refused'
  error: string | null
  created_at: IsoDateTime
}

export interface FeedbackRow {
  id: Id
  message_id: Id
  rating: 'up' | 'down'
  comment: string | null
  /** The tutor answer that was rated. */
  content: string
  created_at: IsoDateTime
}

export interface AdminLlmRequestsEndpoints {
  list: (params?: AdminListParams) => Promise<Paginated<LlmRequestLog>>
}

export interface AdminFeedbackEndpoints {
  list: (params?: AdminListParams) => Promise<Paginated<FeedbackRow>>
}

export function createAdminLlmRequestsEndpoints(http: ApiTransport): AdminLlmRequestsEndpoints {
  return {
    list: (params) => http.getList<LlmRequestLog>('/llm/requests', { query: adminQuery(params) }),
  }
}

export function createAdminFeedbackEndpoints(http: ApiTransport): AdminFeedbackEndpoints {
  return {
    list: (params) => http.getList<FeedbackRow>('/llm/feedback', { query: adminQuery(params) }),
  }
}
