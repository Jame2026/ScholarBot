import type { Metadata } from 'next';

import { getAdminLocale, getTranslator } from '@admin/i18n/request';
import { ADMIN_ROUTES } from '@admin/shared/constants/routes';
import { getDashboard, LatestRunCard, RecentAuditCard, ReviewQueue } from '@admin/widgets/dashboard';
import { PageHeader } from '@admin/widgets/page-header';
import { StatCard } from '@admin/widgets/stat-grid';

export const metadata: Metadata = { title: 'Overview' };

/** Overview: backend counters, the draft review queue, latest run and audit trail. */
export default async function OverviewPage() {
  const locale = await getAdminLocale();
  const t = await getTranslator();
  const { overview, drafts, latestRun } = await getDashboard();
  const subs = overview.subscriptions;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t('overview.title')}
        description={t('ui.dashboard.users', {
          total: overview.users.total,
          staff: overview.users.admins,
        })}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          locale={locale}
          label={t('ui.dashboard.activeSubs')}
          value={subs.active ?? 0}
          hint={t('ui.dashboard.activeSubsHint', { count: subs.pending ?? 0 })}
          href={`${ADMIN_ROUTES.subscriptions}?status=active`}
        />
        <StatCard
          locale={locale}
          label={t('ui.dashboard.drafts')}
          value={overview.catalog.draft_lessons}
          tone={overview.catalog.draft_lessons > 0 ? 'brand' : 'default'}
          hint={t('ui.dashboard.draftsHint', { count: overview.catalog.published_lessons })}
          href={`${ADMIN_ROUTES.lessonsReview}?status=draft`}
        />
        <StatCard
          locale={locale}
          label={t('ui.dashboard.aiRequests')}
          value={overview.ai.requests_today}
          hint={t('ui.dashboard.aiRequestsHint', { count: overview.ai.failed_today })}
          hintTone={overview.ai.failed_today > 0 ? 'danger' : undefined}
          href={ADMIN_ROUTES.llmUsageRequests}
        />
        <StatCard
          locale={locale}
          label={t('ui.dashboard.paidOrders')}
          value={overview.payments.paid_orders}
          tone="success"
          hint={t('ui.dashboard.paidOrdersHint', {
            count: overview.payments.awaiting_payment_orders,
          })}
          hintTone={overview.payments.awaiting_payment_orders > 0 ? 'warning' : undefined}
          href={`${ADMIN_ROUTES.orders}?status=paid`}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <ReviewQueue lessons={drafts} t={t} />
        </div>
        <div className="flex flex-col gap-6 lg:col-span-4">
          <LatestRunCard run={latestRun} t={t} locale={locale} />
          <RecentAuditCard entries={overview.recent_audit_logs} t={t} locale={locale} />
        </div>
      </div>
    </div>
  );
}
