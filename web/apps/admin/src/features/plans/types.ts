/**
 * Plan catalogue as `GET /api/v1/plans` returns it, plus display shaping.
 * Pricing and entitlement resolution stay in the backend; this module only
 * decides display order and labels.
 */

export interface CatalogPlanPrice {
  id: string;
  currency: 'USD' | 'KHR';
  amount_minor: number;
  interval: string;
  interval_count: number;
}

export interface CatalogEntitlements {
  limits?: Record<string, number>;
  flags?: Record<string, boolean>;
  scopes?: Record<string, string>;
}

export interface CatalogPlan {
  id: string;
  code: string;
  name_km: string;
  name_en: string;
  tier: string;
  prices: CatalogPlanPrice[];
  entitlements: CatalogEntitlements;
}

const CURRENCY_ORDER = ['USD', 'KHR'];
const INTERVAL_ORDER = ['day', 'week', 'month', 'quarter', 'year'];

function rank(order: readonly string[], value: string): number {
  const index = order.indexOf(value);
  return index === -1 ? order.length : index;
}

/** USD first, then KHR; within a currency the shorter billing interval first. */
export function sortedPrices(plan: CatalogPlan): CatalogPlanPrice[] {
  return plan.prices
    .slice()
    .sort(
      (a, b) =>
        rank(CURRENCY_ORDER, a.currency) - rank(CURRENCY_ORDER, b.currency) ||
        rank(INTERVAL_ORDER, a.interval) - rank(INTERVAL_ORDER, b.interval),
    );
}

export function isPurchasable(plan: CatalogPlan): boolean {
  return plan.prices.length > 0;
}

export interface EntitlementRow {
  key: string;
  /** Catalog key when the dashboard knows the feature; unknown keys stay visible. */
  labelKey: string | undefined;
  value: boolean | number | string;
  kind: 'flag' | 'quota' | 'scope';
}

const ENTITLEMENT_LABELS: Readonly<Record<string, string>> = {
  ai_questions_per_day: 'plans.entitlements.aiQuestionsPerDay',
  channel_access: 'plans.entitlements.channelAccess',
  tutor_priority: 'plans.entitlements.tutorPriority',
  lesson_access: 'plans.entitlements.lessonAccess',
};

export function entitlementRows(entitlements: CatalogEntitlements): EntitlementRow[] {
  const rows: EntitlementRow[] = [
    ...Object.entries(entitlements.limits ?? {}).map(([key, value]) => ({ key, value, kind: 'quota' as const })),
    ...Object.entries(entitlements.flags ?? {}).map(([key, value]) => ({ key, value, kind: 'flag' as const })),
    ...Object.entries(entitlements.scopes ?? {}).map(([key, value]) => ({ key, value, kind: 'scope' as const })),
  ].map((row) => ({ ...row, labelKey: ENTITLEMENT_LABELS[row.key] }));
  return rows.sort((a, b) => a.key.localeCompare(b.key));
}

/** Flags render as yes/no catalog keys; quotas and scopes render their value. */
export function entitlementValueKey(row: EntitlementRow): string | null {
  if (row.kind !== 'flag') {
    return null;
  }
  return row.value === true ? 'common.yes' : 'common.no';
}
