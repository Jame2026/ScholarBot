import type { EntitlementMap, Plan, PlanPrice } from '@scholarbot/api-client';

/**
 * Plan catalogue types and derivation helpers.
 *
 * The dashboard only *reads* plans: pricing, entitlement resolution and quota
 * arithmetic live in the backend (FRONTEND_ARCHITECTURE §4), so nothing here
 * re-implements plan logic. What this module does own is presentation shaping —
 * which price to show first, how to label an entitlement — because those are
 * display decisions the server cannot make for us.
 */

export type { Plan, PlanPrice };

/** Prices are always `amount_minor` + `currency`; the currency order is fixed. */
export const PLAN_CURRENCY_ORDER = ['USD', 'KHR'] as const;

/**
 * Active prices sorted for display: USD first (the product's primary currency),
 * then KHR, and inactive prices dropped. A plan with no active price is still
 * rendered — a staff member needs to see that gap.
 */
export function activePrices(plan: Plan): PlanPrice[] {
  return plan.prices
    .filter((price) => price.is_active)
    .slice()
    .sort((a, b) => {
      const aRank = PLAN_CURRENCY_ORDER.indexOf(a.currency);
      const bRank = PLAN_CURRENCY_ORDER.indexOf(b.currency);
      return (aRank === -1 ? PLAN_CURRENCY_ORDER.length : aRank) -
        (bRank === -1 ? PLAN_CURRENCY_ORDER.length : bRank);
    });
}

/** True when the plan can be bought (active and carrying at least one price). */
export function isPurchasable(plan: Plan): boolean {
  return plan.is_active && activePrices(plan).length > 0;
}

export interface EntitlementRow {
  /** Raw feature key from the backend's `EntitlementMap`. */
  key: string;
  /** Catalog key when the dashboard knows the feature, otherwise `undefined`. */
  labelKey: string | undefined;
  /** Booleans render as on/off; numbers are quotas. */
  value: boolean | number;
  kind: 'flag' | 'quota';
}

const ENTITLEMENT_LABELS: Readonly<Record<string, string>> = {
  tutor_questions_per_day: 'plans.entitlements.tutorQuestionsPerDay',
  lessons_per_day: 'plans.entitlements.lessonsPerDay',
  offline_reading: 'plans.entitlements.offlineReading',
  large_text: 'plans.entitlements.largeText',
  priority_support: 'plans.entitlements.prioritySupport',
};

/**
 * Flattens an entitlement map into display rows, sorted by key so the same plan
 * always renders its entitlements in the same order.
 *
 * Unknown keys are kept (with `labelKey: undefined`) rather than hidden: a new
 * backend feature must be visible in the dashboard even before its translation
 * lands, otherwise a pricing change ships looking unchanged.
 */
export function entitlementRows(entitlements: EntitlementMap): EntitlementRow[] {
  return Object.entries(entitlements)
    .map(([key, value]) => ({
      key,
      labelKey: ENTITLEMENT_LABELS[key],
      value,
      kind: typeof value === 'number' ? ('quota' as const) : ('flag' as const),
    }))
    .sort((a, b) => a.key.localeCompare(b.key));
}

/** Renders an entitlement value: quotas verbatim, flags as yes/no catalog keys. */
export function entitlementValueKey(row: EntitlementRow): string | null {
  if (row.kind === 'quota') {
    return null;
  }
  return row.value === true ? 'common.yes' : 'common.no';
}
