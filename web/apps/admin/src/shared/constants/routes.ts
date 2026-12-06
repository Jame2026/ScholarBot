/**
 * Every dashboard route segment in one place.
 *
 * Server Actions call `revalidatePath` and the sidebar builds links; both must
 * agree on the URL, and a rename (e.g. `/content` → `/lessons-review`) has to be
 * a one-line change rather than a grep across actions, widgets and pages. Route
 * files themselves keep their literal folder names — this module does not
 * generate the App Router tree.
 */

/** The admin app is a zone mounted under this path of the student app (one origin, one port). */
export const ADMIN_BASE_PATH = '/admin';

/** The shared sign-in page, served by the student app outside the admin zone. */
export const SHARED_LOGIN_PATH = '/login';

/** Prefixes a path for raw fetches and form actions; `next/link` and `redirect` add it themselves. */
export function withBasePath(path: string): string {
  return path === '/' ? ADMIN_BASE_PATH : `${ADMIN_BASE_PATH}${path}`;
}

export const ADMIN_ROUTES = {
  home: '/',
  login: '/login',
  users: '/users',
  user: (userId: string) => `/users/${encodeURIComponent(userId)}`,
  subscriptions: '/subscriptions',
  orders: '/orders',
  order: (orderId: string) => `/orders/${encodeURIComponent(orderId)}`,
  plans: '/plans',
  lessonsReview: '/lessons-review',
  lessonReview: (lessonId: string) => `/lessons-review/${encodeURIComponent(lessonId)}`,
  ingestion: '/ingestion',
  ingestionRun: (runId: string) => `/ingestion/${encodeURIComponent(runId)}`,
  channelsPosts: '/channels-posts',
  llmUsageRequests: '/llm-usage/requests',
  llmUsageFeedback: '/llm-usage/feedback',
  auditLog: '/audit-log',
} as const;

/** Route segments that exist as folders under `app/(dashboard)/`. */
export const ADMIN_DASHBOARD_SEGMENTS = [
  '/users',
  '/subscriptions',
  '/orders',
  '/plans',
  '/lessons-review',
  '/ingestion',
  '/channels-posts',
  '/llm-usage',
  '/audit-log',
] as const;
