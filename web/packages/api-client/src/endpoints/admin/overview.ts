/**
 * Admin: dashboard counters, each owned by its module on the backend.
 */

import type { ApiTransport } from '../../core/fetcher'
import type { AuditLog } from './audit-logs'

export interface AdminOverview {
  users: { total: number; students: number; admins: number }
  subscriptions: Record<string, number>
  payments: { paid_orders: number; awaiting_payment_orders: number; expired_orders: number }
  catalog: { published_lessons: number; draft_lessons: number }
  ai: { requests_today: number; failed_today: number }
  recent_audit_logs: AuditLog[]
}

export interface AdminOverviewEndpoints {
  get: () => Promise<AdminOverview>
}

export function createAdminOverviewEndpoints(http: ApiTransport): AdminOverviewEndpoints {
  return { get: () => http.get<AdminOverview>('/overview') }
}
