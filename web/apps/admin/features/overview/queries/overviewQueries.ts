import type { AdminListParams } from '@scholarbot/api-client';

import { ADMIN_CACHE_TAGS, requireServerApiClient } from '@/lib/api-server';

/**
 * Overview counts.
 *
 * The dashboard has no aggregate endpoint in the admin API, so each KPI is the
 * `total` from a deliberately small (1-row) paginated list call. That keeps the
 * numbers consistent with the lists staff can click through to — a separate stats
 * endpoint could disagree with them — at the cost of a few cheap requests that
 * Next can run in parallel.
 *
 * A failing list degrades that one card to `null` instead of blanking the whole
 * dashboard.
 */
export interface OverviewCounts {
  users: number | null;
  activeSubscriptions: number | null;
  pendingOrders: number | null;
  paidOrders: number | null;
  ingestionRuns: number | null;
  channelPosts: number | null;
  llmRequests: number | null;
  feedback: number | null;
}

const COUNT_PARAMS: AdminListParams = { page: 1, per_page: 1 };

async function countOf(
  loader: (params: AdminListParams) => Promise<{ meta: { total: number } }>,
): Promise<number | null> {
  try {
    const response = await loader(COUNT_PARAMS);
    return response.meta.total;
  } catch {
    return null;
  }
}

export async function getOverviewCounts(): Promise<OverviewCounts> {
  const { client } = await requireServerApiClient([ADMIN_CACHE_TAGS.overview]);

  const [
    users,
    activeSubscriptions,
    pendingOrders,
    paidOrders,
    ingestionRuns,
    channelPosts,
    llmRequests,
    feedback,
  ] = await Promise.all([
    countOf((params) => client.admin.users.list(params)),
    countOf((params) => client.admin.subscriptions.list({ ...params, status: 'active' })),
    countOf((params) => client.admin.orders.list({ ...params, status: 'pending' })),
    countOf((params) => client.admin.orders.list({ ...params, status: 'paid' })),
    countOf((params) => client.admin.ingestionRuns.list(params)),
    countOf((params) => client.admin.channelPosts.list(params)),
    countOf((params) => client.admin.llmRequests.list(params)),
    countOf((params) => client.admin.feedback.list(params)),
  ]);

  return {
    users,
    activeSubscriptions,
    pendingOrders,
    paidOrders,
    ingestionRuns,
    channelPosts,
    llmRequests,
    feedback,
  };
}
