import type { AdminLocale, Translate } from '@admin/i18n/messages';
import { formatAmountMinor } from '@admin/shared/lib/format';
import { entitlementRows, entitlementValueKey, sortedPrices, type CatalogPlan } from '../types';

export interface PlanCardProps {
  plan: CatalogPlan;
  t: Translate;
  locale: AdminLocale;
  /** Highlight (the mockup's featured plan). */
  featured?: boolean;
}

/** One plan: name, prices per interval, and the entitlements it grants. Read-only. */
export function PlanCard({ plan, t, locale, featured = false }: PlanCardProps) {
  const prices = sortedPrices(plan);
  const [primary, ...others] = prices;
  const rows = entitlementRows(plan.entitlements);
  const name = locale === 'km' ? plan.name_km || plan.name_en : plan.name_en || plan.name_km;

  return (
    <article
      className={[
        'flex flex-col gap-4 rounded-xl bg-surface-raised p-5 shadow-sm',
        featured ? 'border-2 border-brand-600' : 'border border-border',
      ].join(' ')}
    >
      <header className="flex items-start justify-between gap-3">
        <div className="flex flex-col">
          <h3 className="font-display text-xl font-bold text-foreground">{name}</h3>
          <span className="font-mono text-xs text-foreground-muted">{plan.code}</span>
        </div>
        {primary ? (
          <div className="text-end">
            <span className="font-display text-2xl font-bold text-brand-600">
              {formatAmountMinor(primary.amount_minor, primary.currency, locale)}
            </span>
            <span className="block text-xs text-foreground-muted">
              {t(`plans.interval.${primary.interval}`)}
            </span>
          </div>
        ) : (
          <span className="text-xs text-foreground-muted">{t('plans.noPrice')}</span>
        )}
      </header>

      {others.length > 0 ? (
        <ul className="flex flex-wrap gap-2 text-xs text-foreground-muted">
          {others.map((price) => (
            <li key={price.id} className="rounded-full bg-surface-muted px-2.5 py-0.5">
              {formatAmountMinor(price.amount_minor, price.currency, locale)} / {t(`plans.interval.${price.interval}`)}
            </li>
          ))}
        </ul>
      ) : null}

      {rows.length === 0 ? (
        <p className="text-sm text-foreground-muted">{t('plans.entitlements.empty')}</p>
      ) : (
        <ul className="flex flex-col gap-2 border-t border-border pt-4 text-sm">
          {rows.map((row) => {
            const valueKey = entitlementValueKey(row);
            return (
              <li key={row.key} className="flex items-center justify-between gap-3">
                <span className="text-foreground-muted">{row.labelKey ? t(row.labelKey) : row.key}</span>
                <span className="font-semibold text-foreground">
                  {valueKey ? t(valueKey) : row.kind === 'scope' ? t(`plans.scope.${row.value}`) : String(row.value)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </article>
  );
}
