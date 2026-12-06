/**
 * Admin: append-only audit log.
 *
 * Every sensitive action (refund, manual activation, role change, publish) writes
 * one row. It is read-only from the dashboard: the backend owns writes.
 */

import type { ApiTransport } from '../../core/fetcher'
import type { Id, IsoDateTime, Paginated } from '../../core/wire'
import type { AdminListParams } from './params'

/**
 * One audit row.
 *
 * `action`/`subject_type`/`subject_id` identify what happened — filters on the
 * list endpoint use the same names.
 */
export interface AuditLog {
  id: Id
  actor_public_id: Id | null
  action: string
  subject_type: string
  subject_id: string
  metadata: Record<string, unknown> | null
  created_at: IsoDateTime
}

/** Audit filters: the shared admin query plus the audit-specific subject fields. */
export interface AdminAuditLogListParams extends AdminListParams {
  action?: string
  subject_type?: string
  subject_id?: Id
}

/** Admin audit log namespace. */
export interface AdminAuditLogsEndpoints {
  list: (params?: AdminAuditLogListParams) => Promise<Paginated<AuditLog>>
}

/** Build the admin audit log endpoints on top of the shared transport. */
export function createAdminAuditLogsEndpoints(http: ApiTransport): AdminAuditLogsEndpoints {
  return {
    list: (params = {}) =>
      http.getList<AuditLog>('/audit-logs', {
        query: {
          page: params.page,
          per_page: params.per_page,
          action: params.action,
          subject_type: params.subject_type,
          subject_id: params.subject_id,
        },
      }),
  }
}
