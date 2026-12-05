import Link from 'next/link';
import type { Metadata } from 'next';

import { EmptyState } from '@scholarbot/ui';

import { PageHeader } from '@/widgets/page-header';
import { listPlans } from '@/features/plans';
import { PlanCard } from '@/features/plans/components/plan-card';
import { getTranslator } from '@/i18n/request';

export const metadata: Metadata = { title: 'Plans' };

/**
 * Plan catalogue (read-only).
 *
 * Staff need to verify what students can buy and what each plan grants, so this
 * screen shows `amount_minor` + `currency` prices (through the shared money
 * helper) and the resolved entitlements exactly as the backend publishes them.
 * Editing plans is deliberately out of scope: pricing and entitlements are backend
 * business rules (FRONTEND_ARCHITECTURE §4), and a write path would need its own
 * audit-logged Server Action.
 */
export default async function PlansPage() {
  const t = await getTranslator();
  const plans = await listPlans();

  return (
    <div>
      <PageHeader title={t('plans.title')} description={t('plans.description')} />

      {plans.length === 0 ? (
        <EmptyState
          title={t('plans.empty')}
          action={
            <Link href="/plans" className="text-sm font-medium text-blue-700 hover:underline">
              {t('common.reset')}
            </Link>
          }
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {plans.map((plan) => (
            <PlanCard key={plan.public_id} plan={plan} />
          ))}
        </div>
      )}
    </div>
  );
}
