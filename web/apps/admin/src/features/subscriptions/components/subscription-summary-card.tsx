import { Badge, Card, EmptyState } from '@scholarbot/ui';

import { DateTimeText } from '@/shared/components/date-time-text';
import { DetailGrid } from '@/shared/components/detail-grid';
import { StatusBadge } from '@/shared/components/status-badge';
import type { AdminSubscription } from '../types';
import { getTranslator } from '@/i18n/request';

export interface SubscriptionSummaryCardProps {
  subscription: AdminSubscription | null;
}

/** Current subscription block reused by the user detail page. */
export async function SubscriptionSummaryCard({ subscription }: SubscriptionSummaryCardProps) {
  const t = await getTranslator();

  if (!subscription) {
    return (
      <Card title={t('users.detail.subscription')}>
        <EmptyState title={t('users.detail.noSubscription')} />
      </Card>
    );
  }

  return (
    <Card
      title={t('users.detail.subscription')}
      description={
        <span className="flex flex-wrap items-center gap-2">
          <StatusBadge area="subscriptions" status={subscription.status} />
          {subscription.cancel_at_period_end ? (
            <Badge variant="warning">{t('subscriptions.columns.cancelAtPeriodEnd')}</Badge>
          ) : null}
        </span>
      }
    >
      <DetailGrid
        fields={[
          { label: t('subscriptions.columns.plan'), value: subscription.plan_code },
          { label: t('users.detail.startedAt'), value: <DateTimeText value={subscription.started_at} /> },
          {
            label: t('users.detail.periodEnd'),
            value: <DateTimeText value={subscription.current_period_end} />,
          },
          {
            label: t('subscriptions.columns.user'),
            value: subscription.user_name,
          },
        ]}
      />
    </Card>
  );
}
