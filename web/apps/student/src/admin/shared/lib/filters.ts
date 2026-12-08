import { z } from 'zod';

/**
 * Server-side list filtering, parsed from `searchParams` with Zod.
 *
 * Tables are rendered on the server with server-side pagination, filtering and
 * sorting: the URL is the single source of truth, so a filtered view is
 * shareable, back/forward works, and the browser never re-fetches a page it
 * already has. `page`/`per_page` follow the API contract (default 20, max 100).
 *
 * This module is isomorphic: the client table components use
 * `buildListSearchParams`, the server pages use `parseListQuery`.
 */

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

export const sortDirectionSchema = z.enum(['asc', 'desc']);

const baseListShape = {
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
  // Out-of-range values are *clamped* rather than reset: a staff member asking
  // for more rows than the API allows should get the maximum. `catch` handles
  // genuinely unparseable input (falling back to the default page size).
  per_page: z.coerce
    .number()
    .int()
    .min(1)
    .catch(DEFAULT_PAGE_SIZE)
    .transform((value) => Math.min(Math.max(value, 1), MAX_PAGE_SIZE)),
  q: z
    .string()
    .trim()
    .max(120)
    .transform((value) => (value.length === 0 ? undefined : value))
    .optional()
    .catch(undefined),
  direction: sortDirectionSchema.catch('desc'),
} as const;

export const baseListQuerySchema = z.object(baseListShape);

export type BaseListQuery = z.infer<typeof baseListQuerySchema>;

/** Raw Next.js `searchParams` value (`string | string[] | undefined` per key). */
export type RawSearchParams = Record<string, string | string[] | undefined>;

/**
 * `?sort=` is validated against an allow-list per resource. The backend would
 * reject an unknown column, but validating here keeps a hand-edited URL from
 * producing an error page and stops column ordering leaking from the UI shape.
 */
function sortSchema<T extends readonly [string, ...string[]]>(fields: T) {
  return z.enum(fields).optional().catch(undefined);
}

export const USER_SORT_FIELDS = ['created_at', 'last_seen_at', 'first_name'] as const;
export const ORDER_SORT_FIELDS = ['created_at', 'amount_minor', 'paid_at'] as const;
export const SUBSCRIPTION_SORT_FIELDS = ['created_at', 'current_period_end', 'started_at'] as const;
export const LESSON_SORT_FIELDS = ['published_at', 'sort_order', 'title_km'] as const;
export const INGESTION_SORT_FIELDS = ['started_at', 'finished_at', 'status'] as const;
export const CHANNEL_POST_SORT_FIELDS = ['scheduled_at', 'dispatched_at', 'created_at'] as const;
export const LLM_REQUEST_SORT_FIELDS = ['created_at', 'latency_ms', 'cost_minor'] as const;
export const FEEDBACK_SORT_FIELDS = ['created_at', 'rating'] as const;

/**
 * Filter values are the *API's* literals (they are sent back as `?status=`), so
 * they must match the api-client union types exactly.
 */
export const USER_ROLES = ['student', 'support', 'content_editor', 'admin', 'owner'] as const;
export const USER_STATUSES = ['active', 'blocked', 'deleted'] as const;
export const SUBSCRIPTION_STATUSES = ['pending', 'active', 'past_due', 'canceled', 'expired'] as const;
export const ORDER_STATUSES = [
  'created',
  'awaiting_payment',
  'paid',
  'failed',
  'expired',
  'refunded',
] as const;
export const LESSON_STATUSES = ['draft', 'published'] as const;
export const INGESTION_STATUSES = ['running', 'completed', 'partial', 'failed'] as const;
export const CHANNEL_POST_STATUSES = ['scheduled', 'sent', 'failed'] as const;
export const LLM_REQUEST_STATUSES = ['succeeded', 'failed', 'timeout', 'refused'] as const;
export const FEEDBACK_RATINGS = ['up', 'down'] as const;

export type UserRoleFilter = (typeof USER_ROLES)[number];
export type UserStatusFilter = (typeof USER_STATUSES)[number];
export type SubscriptionStatusFilter = (typeof SUBSCRIPTION_STATUSES)[number];
export type OrderStatusFilter = (typeof ORDER_STATUSES)[number];
export type LessonStatusFilter = (typeof LESSON_STATUSES)[number];
export type IngestionStatusFilter = (typeof INGESTION_STATUSES)[number];
export type ChannelPostStatusFilter = (typeof CHANNEL_POST_STATUSES)[number];
export type LlmRequestStatusFilter = (typeof LLM_REQUEST_STATUSES)[number];
export type FeedbackRatingFilter = (typeof FEEDBACK_RATINGS)[number];

export const userListQuerySchema = baseListQuerySchema.extend({
  role: z.enum(USER_ROLES).optional().catch(undefined),
  status: z.enum(USER_STATUSES).optional().catch(undefined),
  sort: sortSchema(USER_SORT_FIELDS),
});

export const subscriptionListQuerySchema = baseListQuerySchema.extend({
  status: z.enum(SUBSCRIPTION_STATUSES).optional().catch(undefined),
  sort: sortSchema(SUBSCRIPTION_SORT_FIELDS),
});

export const orderListQuerySchema = baseListQuerySchema.extend({
  status: z.enum(ORDER_STATUSES).optional().catch(undefined),
  sort: sortSchema(ORDER_SORT_FIELDS),
});

export const lessonListQuerySchema = baseListQuerySchema.extend({
  status: z.enum(LESSON_STATUSES).optional().catch(undefined),
  sort: sortSchema(LESSON_SORT_FIELDS),
});

export const ingestionListQuerySchema = baseListQuerySchema.extend({
  status: z.enum(INGESTION_STATUSES).optional().catch(undefined),
  sort: sortSchema(INGESTION_SORT_FIELDS),
});

export const channelPostListQuerySchema = baseListQuerySchema.extend({
  status: z.enum(CHANNEL_POST_STATUSES).optional().catch(undefined),
  sort: sortSchema(CHANNEL_POST_SORT_FIELDS),
});

export const llmRequestListQuerySchema = baseListQuerySchema.extend({
  status: z.enum(LLM_REQUEST_STATUSES).optional().catch(undefined),
  sort: sortSchema(LLM_REQUEST_SORT_FIELDS),
});

export const feedbackListQuerySchema = baseListQuerySchema.extend({
  // The API stores `rating` as 1 | -1; the URL uses the readable `up` | `down`
  // and `toApiListParams` maps it back to the numeric value.
  rating: z.enum(FEEDBACK_RATINGS).optional().catch(undefined),
  sort: sortSchema(FEEDBACK_SORT_FIELDS),
});

export type UserListQuery = z.infer<typeof userListQuerySchema>;
export type SubscriptionListQuery = z.infer<typeof subscriptionListQuerySchema>;
export type OrderListQuery = z.infer<typeof orderListQuerySchema>;
export type LessonListQuery = z.infer<typeof lessonListQuerySchema>;
export type IngestionListQuery = z.infer<typeof ingestionListQuerySchema>;
export type ChannelPostListQuery = z.infer<typeof channelPostListQuerySchema>;
export type LlmRequestListQuery = z.infer<typeof llmRequestListQuerySchema>;
export type FeedbackListQuery = z.infer<typeof feedbackListQuerySchema>;

function firstValue(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) {
    return value[0];
  }
  return value;
}

export function flattenSearchParams(params: RawSearchParams): Record<string, string | undefined> {
  const flat: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(params)) {
    const first = firstValue(value);
    if (first !== undefined) {
      flat[key] = first;
    }
  }
  return flat;
}

/**
 * Parses untrusted `searchParams` into a typed query. Invalid values fall back
 * to defaults instead of throwing: a hand-edited URL must not produce a 500.
 */
export function parseListQuery<S extends z.ZodType>(
  schema: S,
  params: RawSearchParams,
): z.infer<S> {
  return schema.parse(flattenSearchParams(params));
}

/**
 * Builds a query string for pagination/sorting links, preserving the current
 * filters. Empty values are removed so URLs stay readable and stable.
 */
export function buildListSearchParams(
  query: Record<string, string | number | undefined | null>,
  base?: URLSearchParams | string,
): string {
  const params = new URLSearchParams(base);
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') {
      params.delete(key);
      continue;
    }
    params.set(key, String(value));
  }
  const queryString = params.toString();
  return queryString.length > 0 ? `?${queryString}` : '';
}

/**
 * Converts the parsed query into the API client's list parameters
 * (`page`, `per_page`, `q`, `status`, `sort`, `direction`).
 *
 * Feedback's rating filter is handled in the feedback feature, which owns the
 * numeric mapping (`up` → `1`).
 */
export function toApiListParams(query: BaseListQuery & { status?: string; sort?: string }) {
  return {
    page: query.page,
    per_page: query.per_page,
    q: query.q,
    status: query.status,
    sort: query.sort,
    direction: query.direction,
  };
}

export interface PageRange {
  from: number;
  to: number;
}

/** 1-based inclusive record range for "showing X–Y of Z". */
export function pageRange(page: number, perPage: number, total: number): PageRange {
  if (total === 0) {
    return { from: 0, to: 0 };
  }
  const from = Math.min((page - 1) * perPage + 1, total);
  const to = Math.min(page * perPage, total);
  return { from, to };
}

/** Total pages from the API meta, clamped to at least 1 for `pageCount`. */
export function totalPages(total: number, perPage: number): number {
  if (perPage <= 0) {
    return 1;
  }
  return Math.max(1, Math.ceil(total / perPage));
}

/** Current sorting as TanStack `SortingState` (one column: the API takes one). */
export function toSortingState(
  query: BaseListQuery & { sort?: string },
): { id: string; desc: boolean }[] {
  if (!query.sort) {
    return [];
  }
  return [{ id: query.sort, desc: query.direction === 'desc' }];
}
