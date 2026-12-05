import { ADMIN_CACHE_TAGS, requireServerApiClient } from '@/server/api';
import type { AuditLogListQuery } from '../schemas/audit-log-schemas';
import type { AuditLogEntry } from '../types';

/**
 * Server-side audit-log query.
 *
 * The admin API exposes `GET /admin/v1/audit-logs` but `@scholarbot/api-client`
 * has no typed method for it yet, so this uses the client's generic `getList`.
 * Everything else — bearer token from the session cookie, `no-store`, the
 * revalidation tag, the timeout — still comes from the shared server client, so
 * this endpoint behaves like every other admin read.
 */

export interface AuditLogPage {
  entries: AuditLogEntry[];
  total: number;
  totalPages: number;
  page: number;
  perPage: number;
}

/** Only the parameters the endpoint documents; `sort` is not accepted. */
function toAuditQuery(query: AuditLogListQuery) {
  return {
    page: query.page,
    per_page: query.per_page,
    action: query.action,
    subject_type: query.subject_type,
    subject_id: query.subject_id,
  };
}

export async function listAuditLogs(query: AuditLogListQuery): Promise<AuditLogPage> {
  const { client } = await requireServerApiClient([ADMIN_CACHE_TAGS.auditLog]);
  const response = await client.getList<AuditLogEntry>('/admin/audit-logs', {
    query: toAuditQuery(query),
  });
  return {
    entries: response.data,
    total: response.meta.total,
    totalPages: Math.max(1, response.meta.total_pages),
    page: response.meta.page,
    perPage: response.meta.per_page,
  };
}
