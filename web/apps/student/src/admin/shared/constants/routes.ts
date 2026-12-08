/**
 * Every dashboard route segment in one place.
 *
 * Server Actions call `revalidatePath` and the sidebar builds links; both must
 * agree on the URL, and a rename (e.g. `/content` → `/lessons-review`) has to be
 * a one-line change rather than a grep across actions, widgets and pages. Route
 * files themselves keep their literal folder names — this module does not
 * generate the App Router tree.
 */

/** The admin section is mounted at this path inside the unified app. */
export const ADMIN_BASE_PATH = '/admin';

/** The shared sign-in page, served by the student app outside the admin section. */
export const SHARED_LOGIN_PATH = '/login';

/** Prefixes a path for raw fetches and form actions. */
export function withBasePath(path: string): string {
  return path === '/' ? ADMIN_BASE_PATH : `${ADMIN_BASE_PATH}${path}`;
}

export const ADMIN_ROUTES = {
  home: '/admin',
  login: '/admin/login',
  users: '/admin/users',
  user: (userId: string) => `/admin/users/${encodeURIComponent(userId)}`,
  subscriptions: '/admin/subscriptions',
  orders: '/admin/orders',
  order: (orderId: string) => `/admin/orders/${encodeURIComponent(orderId)}`,
  plans: '/admin/plans',
  lessonsReview: '/admin/lessons-review',
  lessonReview: (lessonId: string) => `/admin/lessons-review/${encodeURIComponent(lessonId)}`,
  ingestion: '/admin/ingestion',
  ingestionRun: (runId: string) => `/admin/ingestion/${encodeURIComponent(runId)}`,
  channelsPosts: '/admin/channels-posts',
  llmUsageRequests: '/admin/llm-usage/requests',
  llmUsageFeedback: '/admin/llm-usage/feedback',
  auditLog: '/admin/audit-log',
} as const;

/** Route segments that exist as folders under `app/admin/(dashboard)/`. */
export const ADMIN_DASHBOARD_SEGMENTS = [
  '/admin/users',
  '/admin/subscriptions',
  '/admin/orders',
  '/admin/plans',
  '/admin/lessons-review',
  '/admin/ingestion',
  '/admin/channels-posts',
  '/admin/llm-usage',
  '/admin/audit-log',
] as const;
