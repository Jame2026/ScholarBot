import type { Metadata } from 'next';

import { PageHeader } from '@/components/PageHeader';
import { KpiGrid } from '@/features/overview/components/KpiGrid';
import { RecentActivity } from '@/features/overview/components/RecentActivity';
import { getOverviewCounts } from '@/features/overview/queries/overviewQueries';
import { getRecentActivity } from '@/features/overview/queries/recentActivityQueries';
import { getAdminLocale, getTranslator } from '@/lib/i18n';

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

      <KpiGrid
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
          users: '/users',
          subscriptions: '/subscriptions?status=active',
          pendingOrders: '/orders?status=pending',
          paidOrders: '/orders?status=paid',
          ingestion: '/ingestion',
          channelPosts: '/channel-posts',
          llmRequests: '/llm/requests',
          feedback: '/llm/feedback',
        }}
      />

      <RecentActivity orders={activity.orders} runs={activity.runs} />
    </div>
  );
}
