import type { Metadata } from 'next';

import { getAdminLocale, getTranslator } from '@/i18n/request';
import { ADMIN_ROUTES } from '@/shared/constants/routes';
import { PageHeader } from '@/widgets/page-header';
import { RecentActivity } from '@/widgets/recent-activity';
import { getRecentActivity } from '@/widgets/recent-activity/queries/recent-activity';
import { StatGrid } from '@/widgets/stat-grid';
import { getOverviewCounts } from '@/widgets/stat-grid/queries/overview-counts';

export const metadata: Metadata = { title: 'Overview' };

/**
 * Overview dashboard.
 *
 * Counts and recent activity are fetched in parallel on the server; the two
 * blocks stream independently through their own Suspense boundaries so a slow
 * ingestion list cannot delay the KPI row.
 */
export default async function OverviewPage() {
  const locale = await getAdminLocale();
  const t = await getTranslator();
  const [counts, activity] = await Promise.all([getOverviewCounts(), getRecentActivity()]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t('overview.title')} description={t('overview.description')} />

      <StatGrid
        counts={counts}
        locale={locale}
        labels={{
          totalUsers: t('overview.totalUsers'),
          activeSubscriptions: t('overview.activeSubscriptions'),
          pendingOrders: t('overview.pendingOrders'),
          paidOrders: t('overview.paidOrders'),
          ingestionRuns: t('overview.ingestionRuns'),
          channelPosts: t('overview.channelPosts'),
          llmRequests: t('overview.llmRequests'),
          feedbackTotal: t('overview.feedbackTotal'),
          kpiHint: t('overview.kpiHint'),
        }}
        hrefs={{
          users: ADMIN_ROUTES.users,
          subscriptions: `${ADMIN_ROUTES.subscriptions}?status=active`,
          pendingOrders: `${ADMIN_ROUTES.orders}?status=pending`,
          paidOrders: `${ADMIN_ROUTES.orders}?status=paid`,
          ingestion: ADMIN_ROUTES.ingestion,
          channelPosts: ADMIN_ROUTES.channelsPosts,
          llmRequests: ADMIN_ROUTES.llmUsageRequests,
          feedback: ADMIN_ROUTES.llmUsageFeedback,
        }}
      />

      <RecentActivity orders={activity.orders} runs={activity.runs} />
    </div>
  );
}
