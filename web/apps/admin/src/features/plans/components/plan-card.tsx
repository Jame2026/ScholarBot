import { Badge, Card, EmptyState } from '@scholarbot/ui';

import { AmountText } from '@/shared/components/amount-text';
import { getTranslator } from '@/i18n/request';
import type { Plan } from '../types';
import { activePrices, entitlementRows } from '../types';

export interface PlanCardProps {
  plan: Plan;
}

/**
 * One plan with its prices and entitlements.
 *
 * Read-only by design: pricing and entitlements are backend business rules
 * (FRONTEND_ARCHITECTURE §4), so the dashboard surfaces them for verification
 * rather than editing them. Money always renders from `amount_minor` + `currency`
 * through the shared money helper — never a float, never a re-derived total.
 */
export async function PlanCard({ plan }: PlanCardProps) {
  const t = await getTranslator();
  const prices = activePrices(plan);
  const entitlements = entitlementRows(plan.entitlements);
  const name = plan.name_km || plan.name_en || plan.code;

  return (
    <Card
      title={name}
      description={
        <span className="flex flex-wrap items-center gap-2">
          <code className="text-xs text-slate-600">{plan.code}</code>
          <Badge variant={plan.is_active ? 'success' : 'neutral'}>
            {plan.is_active ? t('plans.active') : t('plans.inactive')}
          </Badge>
          <span className="text-xs text-slate-500">
            {t('plans.days', { days: plan.days })}
          </span>
        </span>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-sm leading-relaxed text-slate-600">
          {plan.description_km ?? plan.description_en ?? t('plans.noDescription')}
        </p>

        <section aria-label={t('plans.prices')}>
          <h3 className="mb-1 text-xs font-medium text-slate-500">{t('plans.prices')}</h3>
          {prices.length === 0 ? (
            <p className="text-sm text-amber-800">{t('plans.noActivePrice')}</p>
          ) : (
            <ul className="flex flex-wrap gap-3">
              {prices.map((price) => (
                <li
                  key={price.public_id}
                  className="rounded-md border border-slate-200 px-3 py-1.5 text-sm"
                >
                  <AmountText amountMinor={price.amount_minor} currency={price.currency} />
                  <span className="ml-2 text-xs text-slate-500">{price.currency}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-label={t('plans.entitlements.title')}>
          <h3 className="mb-1 text-xs font-medium text-slate-500">
            {t('plans.entitlements.title')}
          </h3>
          {entitlements.length === 0 ? (
            <EmptyState title={t('plans.entitlements.empty')} />
          ) : (
            <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
              {entitlements.map((row) => (
                <div key={row.key} className="min-w-0">
                  <dt className="text-xs text-slate-500">
                    {row.labelKey ? t(row.labelKey) : row.key}
                  </dt>
                  <dd className="text-sm text-slate-900">
                    {row.kind === 'quota'
                      ? String(row.value)
                      : t(row.value === true ? 'common.yes' : 'common.no')}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </section>
      </div>
    </Card>
  );
}
