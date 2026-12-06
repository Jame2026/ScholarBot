/**
 * Shared admin query and input shapes.
 *
 * Admin tables are server-paginated (FRONTEND_ARCHITECTURE.md §9.4), so filters
 * and sorting travel to the API rather than being applied client-side.
 */

import type { QueryValue } from '../../core/fetcher'

/**
 * Shared admin list query.
 */
export interface AdminListParams {
  page?: number
  per_page?: number
  q?: string
  status?: string
  /** Filter by role for user lists (`student`/`staff`/`admin`). */
  role?: string
  /** Feedback filter: `up` | `down`. */
  rating?: string
  sort?: string
  direction?: 'asc' | 'desc'
}

/** Optional reason attached to sensitive admin actions (written to the audit log). */
export interface AdminReasonInput {
  reason?: string
}

/** Map admin list params onto the snake_case query shape. */
export function adminQuery(params: AdminListParams = {}): Record<string, QueryValue> {
  return {
    page: params.page,
    per_page: params.per_page,
    q: params.q,
    status: params.status,
    role: params.role,
    rating: params.rating,
    sort: params.sort,
    direction: params.direction,
  }
}
