/**
 * Admin namespace: composes every admin resource group.
 *
 * One file per resource keeps a large surface navigable; this barrel is the only
 * place that knows about all of them.
 */

import type { ApiTransport } from '../../core/fetcher'
import { createAdminChannelPostsEndpoints, type AdminChannelPostsEndpoints } from './channel-posts'
import { createAdminIngestionEndpoints, type AdminIngestionEndpoints } from './ingestion'
import { createAdminLessonsEndpoints, type AdminLessonsEndpoints } from './lessons-review'
import {
  createAdminFeedbackEndpoints,
  createAdminLlmRequestsEndpoints,
  type AdminFeedbackEndpoints,
  type AdminLlmRequestsEndpoints,
} from './llm-usage'
import { createAdminOrdersEndpoints, type AdminOrdersEndpoints } from './orders'
import { createAdminPaymentsEndpoints, type AdminPaymentsEndpoints } from './payments'
import {
  createAdminSubscriptionsEndpoints,
  type AdminSubscriptionsEndpoints,
} from './subscriptions'
import { createAdminUsersEndpoints, type AdminUsersEndpoints } from './users'
import { createAdminAuditLogsEndpoints, type AdminAuditLogsEndpoints } from './audit-logs'

export type { AdminAuditLogListParams, AdminAuditLogsEndpoints, AuditLog } from './audit-logs'
export type {
  AdminChannelPostsEndpoints,
  ChannelPost,
  ChannelPostCreateInput,
} from './channel-posts'
export type {
  AdminIngestionEndpoints,
  IngestionRun,
  IngestionRunDetail,
  IngestionRunItem,
  IngestionRunStatus,
} from './ingestion'
export type { AdminLessonReviewInput, AdminLessonsEndpoints } from './lessons-review'
export type {
  AdminFeedbackEndpoints,
  AdminLlmRequestsEndpoints,
  FeedbackRow,
  LlmRequestLog,
} from './llm-usage'
export type {
  AdminOrder,
  AdminOrderDetail,
  AdminOrdersEndpoints,
  Refund,
  RefundInput,
} from './orders'
export type { AdminPayment, AdminPaymentsEndpoints } from './payments'
export type { AdminListParams, AdminReasonInput } from './params'
export type {
  AdminSubscription,
  AdminSubscriptionActivateInput,
  AdminSubscriptionsEndpoints,
} from './subscriptions'
export type {
  AdminUser,
  AdminUserDetail,
  AdminUserUpdateInput,
  AdminUsersEndpoints,
  TelegramAccount,
} from './users'

/** The admin namespace of the API client. */
export interface AdminEndpoints {
  users: AdminUsersEndpoints
  subscriptions: AdminSubscriptionsEndpoints
  orders: AdminOrdersEndpoints
  payments: AdminPaymentsEndpoints
  ingestionRuns: AdminIngestionEndpoints
  lessons: AdminLessonsEndpoints
  channelPosts: AdminChannelPostsEndpoints
  llmRequests: AdminLlmRequestsEndpoints
  feedback: AdminFeedbackEndpoints
  auditLogs: AdminAuditLogsEndpoints
}

/** Build the whole admin namespace on top of the shared transport. */
export function createAdminEndpoints(http: ApiTransport): AdminEndpoints {
  return {
    users: createAdminUsersEndpoints(http),
    subscriptions: createAdminSubscriptionsEndpoints(http),
    orders: createAdminOrdersEndpoints(http),
    payments: createAdminPaymentsEndpoints(http),
    ingestionRuns: createAdminIngestionEndpoints(http),
    lessons: createAdminLessonsEndpoints(http),
    channelPosts: createAdminChannelPostsEndpoints(http),
    llmRequests: createAdminLlmRequestsEndpoints(http),
    feedback: createAdminFeedbackEndpoints(http),
    auditLogs: createAdminAuditLogsEndpoints(http),
  }
}
