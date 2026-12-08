import type { Metadata } from 'next';

import { EmptyState } from '@scholarbot/ui';

import { listPlans, PlanCard } from '@admin/features/plans';
import { getAdminLocale, getTranslator } from '@admin/i18n/request';
import { PageHeader } from '@admin/widgets/page-header';

export const metadata: Metadata = { title: 'Plans' };

/** Read-only plan catalogue: pricing and entitlements are owned by the backend. */
export default async function PlansPage() {
  const locale = await getAdminLocale();
  const t = await getTranslator();
  const plans = await listPlans();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t('plans.title')} description={t('plans.description')} />
      {plans.length === 0 ? (
        <EmptyState title={t('plans.empty')} />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {plans.map((plan) => (
            <PlanCard key={plan.id} plan={plan} t={t} locale={locale} featured={plan.tier === 'pro'} />
          ))}
        </div>
      )}
    </div>
  );
}
