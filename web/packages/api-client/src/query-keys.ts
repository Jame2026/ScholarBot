/**
 * TanStack Query keys — the single place query keys are defined.
 *
 * Every key is produced by a factory in {@link queryKeys}, so invalidation is a
 * reference to the same factory that produced the key: no stringly-typed keys
 * drifting apart between a `useQuery` and its `invalidateQueries`
 * (FRONTEND_ARCHITECTURE.md §15).
 *
 * Keys are hierarchical: `['admin', 'users', 'list', params]` is invalidated by
 * `queryKeys.admin.users.all()`, which lets a mutation clear a whole resource
 * without knowing every filter combination.
 */

import type { AdminListParams } from './endpoints/admin/params'
import type { Id } from './core/wire'
import type { ListLessonsInput } from './endpoints/lessons'

/** Any key produced by {@link queryKeys}. */
export type QueryKey = readonly unknown[]

/** Query keys for every resource area of the API client. */
export const queryKeys = {
  /** Current user: identity, entitlements, subscription, quota. */
  me: {
    all: (): QueryKey => ['me'],
    detail: (): QueryKey => ['me', 'detail'],
    subscription: (): QueryKey => ['me', 'subscription'],
    entitlements: (): QueryKey => ['me', 'entitlements'],
    usage: (): QueryKey => ['me', 'usage'],
  },

  /** Catalog: grades → subjects → chapters → lessons. */
  lessons: {
    all: (): QueryKey => ['lessons'],
    grades: (): QueryKey => ['lessons', 'grades'],
    subjects: (gradeId?: Id): QueryKey => ['lessons', 'subjects', gradeId ?? 'all'],
    chapters: (subjectId: Id): QueryKey => ['lessons', 'chapters', subjectId],
    /** Lesson list for one filter combination. */
    list: (input: ListLessonsInput = {}): QueryKey => ['lessons', 'list', input],
    detail: (lessonId: Id): QueryKey => ['lessons', 'detail', lessonId],
  },

  /** Plans and prices. */
  plans: {
    all: (): QueryKey => ['plans'],
    list: (): QueryKey => ['plans', 'list'],
  },

  /** Checkout orders; the detail key is also the polling key. */
  orders: {
    all: (): QueryKey => ['orders'],
    detail: (publicId: Id): QueryKey => ['orders', 'detail', publicId],
  },

  /** Subscription lifecycle. */
  subscriptions: {
    all: (): QueryKey => ['subscriptions'],
    current: (): QueryKey => ['subscriptions', 'current'],
  },

  /** AI tutor: quota usage and per-message feedback. */
  tutor: {
    all: (): QueryKey => ['tutor'],
    usage: (): QueryKey => ['tutor', 'usage'],
    feedback: (messageId: Id): QueryKey => ['tutor', 'feedback', messageId],
  },

  /** Admin tables, all server-paginated. */
  admin: {
    all: (): QueryKey => ['admin'],
    users: {
      all: (): QueryKey => ['admin', 'users'],
      list: (params: AdminListParams = {}): QueryKey => ['admin', 'users', 'list', params],
      detail: (id: Id): QueryKey => ['admin', 'users', 'detail', id],
    },
    subscriptions: {
      all: (): QueryKey => ['admin', 'subscriptions'],
      list: (params: AdminListParams = {}): QueryKey => ['admin', 'subscriptions', 'list', params],
      detail: (id: Id): QueryKey => ['admin', 'subscriptions', 'detail', id],
    },
    orders: {
      all: (): QueryKey => ['admin', 'orders'],
      list: (params: AdminListParams = {}): QueryKey => ['admin', 'orders', 'list', params],
      detail: (id: Id): QueryKey => ['admin', 'orders', 'detail', id],
    },
    payments: {
      all: (): QueryKey => ['admin', 'payments'],
      list: (params: AdminListParams = {}): QueryKey => ['admin', 'payments', 'list', params],
    },
    ingestionRuns: {
      all: (): QueryKey => ['admin', 'ingestion-runs'],
      list: (params: AdminListParams = {}): QueryKey => ['admin', 'ingestion-runs', 'list', params],
      detail: (id: Id): QueryKey => ['admin', 'ingestion-runs', 'detail', id],
    },
    lessons: {
      all: (): QueryKey => ['admin', 'lessons'],
      list: (params: AdminListParams = {}): QueryKey => ['admin', 'lessons', 'list', params],
      detail: (id: Id): QueryKey => ['admin', 'lessons', 'detail', id],
    },
    channelPosts: {
      all: (): QueryKey => ['admin', 'channel-posts'],
      list: (params: AdminListParams = {}): QueryKey => ['admin', 'channel-posts', 'list', params],
    },
    llmRequests: {
      all: (): QueryKey => ['admin', 'llm-requests'],
      list: (params: AdminListParams = {}): QueryKey => ['admin', 'llm-requests', 'list', params],
    },
    feedback: {
      all: (): QueryKey => ['admin', 'feedback'],
      list: (params: AdminListParams = {}): QueryKey => ['admin', 'feedback', 'list', params],
    },
    auditLogs: {
      all: (): QueryKey => ['admin', 'audit-logs'],
      list: (params: AdminListParams = {}): QueryKey => ['admin', 'audit-logs', 'list', params],
    },
  },
} as const
