/**
 * Admin namespace: composes every admin resource group.
 *
 * Paths are relative to `/admin/v1`; the shapes mirror the backend resources.
 */

import type { ApiTransport } from '../../core/fetcher'
import { createAdminAuditLogsEndpoints, type AdminAuditLogsEndpoints } from './audit-logs'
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
import { createAdminOverviewEndpoints, type AdminOverviewEndpoints } from './overview'
import {
  createAdminSubscriptionsEndpoints,
  type AdminSubscriptionsEndpoints,
} from './subscriptions'
import { createAdminUsersEndpoints, type AdminUsersEndpoints } from './users'

export type { AdminAuditLogListParams, AdminAuditLogsEndpoints, AuditLog } from './audit-logs'
export type { AdminChannelPostsEndpoints, ChannelPost } from './channel-posts'
export type {
  AdminIngestionEndpoints,
  IngestionRun,
  IngestionRunDetail,
  IngestionRunItem,
  IngestionRunStatus,
} from './ingestion'
export type {
  AdminLesson,
  AdminLessonDetail,
  AdminLessonReviewInput,
  AdminLessonSection,
  AdminLessonSectionType,
  AdminLessonStatus,
  AdminLessonsEndpoints,
} from './lessons-review'
export type {
  AdminFeedbackEndpoints,
  AdminLlmRequestsEndpoints,
  FeedbackRow,
  LlmRequestLog,
} from './llm-usage'
export type {
  AdminOrder,
  AdminOrderDetail,
  AdminOrderStatus,
  AdminOrdersEndpoints,
  AdminPayment,
  Refund,
  RefundInput,
} from './orders'
export type { AdminOverview, AdminOverviewEndpoints } from './overview'
export type { AdminListParams, AdminReasonInput } from './params'
export type {
  AdminSubscription,
  AdminSubscriptionActionInput,
  AdminSubscriptionStatus,
  AdminSubscriptionsEndpoints,
} from './subscriptions'
export type { AdminRoleChangeInput, AdminUser, AdminUsersEndpoints } from './users'

/** The admin namespace of the API client. */
export interface AdminEndpoints {
  overview: AdminOverviewEndpoints
  users: AdminUsersEndpoints
  subscriptions: AdminSubscriptionsEndpoints
  orders: AdminOrdersEndpoints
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
    overview: createAdminOverviewEndpoints(http),
    users: createAdminUsersEndpoints(http),
    subscriptions: createAdminSubscriptionsEndpoints(http),
    orders: createAdminOrdersEndpoints(http),
    ingestionRuns: createAdminIngestionEndpoints(http),
    lessons: createAdminLessonsEndpoints(http),
    channelPosts: createAdminChannelPostsEndpoints(http),
    llmRequests: createAdminLlmRequestsEndpoints(http),
    feedback: createAdminFeedbackEndpoints(http),
    auditLogs: createAdminAuditLogsEndpoints(http),
  }
}
