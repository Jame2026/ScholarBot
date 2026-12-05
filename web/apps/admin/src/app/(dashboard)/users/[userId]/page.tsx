import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';

import { Card } from '@scholarbot/ui';

import { DateTimeText } from '@/shared/components/date-time-text';
import { PageHeader } from '@/widgets/page-header/components/page-header';
import { StatusBadge } from '@/shared/components/status-badge';
import { UserProfileCard } from '@/features/users/components/user-profile-card';
import { UserTelegramCard } from '@/features/users/components/user-telegram-card';
import { UserUpdateForm } from '@/features/users/components/user-update-form';
import { getUser } from '@/features/users/queries/users-queries';
import { displayUserName } from '@/features/users/types';
import { OrderSummaryList } from '@/features/orders-payments/components/order-summary-list';
import { SubscriptionSummaryCard } from '@/features/subscriptions/components/subscription-summary-card';
import { getTranslator } from '@/i18n/request';
import { can } from '@/shared/lib/permissions';
import { requireStaff } from '@/server/session';
import { labelKeyForRole } from '@/shared/lib/status';

export const metadata: Metadata = { title: 'User' };

/**
 * User detail: profile, Telegram accounts, current subscription, orders.
 *
 * The order of the cards follows the support workflow: identify the person, verify
 * their Telegram identity, check what they paid for, then look at the individual
 * orders. The update form is only rendered for roles that may mutate accounts,
 * and the action re-checks that permission server-side anyway.
 */
export default async function UserDetailPage({
  params,
}: {
  params: Promise<{ userId: string }>;
}) {
  const { userId } = await params;
  const session = await requireStaff();
  const t = await getTranslator();
  const user = await getUser(decodeURIComponent(userId));

  if (!user) {
    notFound();
  }

  const canManage = can(session.role, 'manage_users');

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={displayUserName(user)}
        breadcrumb={
          <Link href="/users" className="hover:underline">
            {t('users.title')}
          </Link>
        }
        actions={
          <div className="flex items-center gap-2">
            <span className="text-sm text-slate-500">{t('users.columns.role')}:</span>
            <span className="text-sm font-medium">{t(labelKeyForRole(user.role))}</span>
            <StatusBadge area="users" status={user.status} />
          </div>
        }
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <UserProfileCard user={user} />
        <UserTelegramCard accounts={user.telegram_accounts} />
        <SubscriptionSummaryCard subscription={user.subscription} />
        <Card title={t('users.update.title')} description={t('users.update.description')}>
          <UserUpdateForm
            userId={user.public_id}
            initialRole={user.role}
            initialStatus={user.status}
            canManage={canManage}
          />
        </Card>
      </div>

      <section aria-labelledby="user-orders-heading">
        <h2 id="user-orders-heading" className="mb-2 text-lg font-semibold text-slate-900">
          {t('users.detail.orders')}
        </h2>
        <OrderSummaryList orders={user.orders} emptyMessage={t('users.detail.noOrders')} />
      </section>

      <p className="text-xs text-slate-400">
        {t('common.updatedAt')}: <DateTimeText value={user.updated_at} />
      </p>
    </div>
  );
}
