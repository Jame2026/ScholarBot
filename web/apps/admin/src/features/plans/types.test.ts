import { describe, expect, it } from 'vitest';

import {
  activePrices,
  entitlementRows,
  entitlementValueKey,
  isPurchasable,
  PLAN_CURRENCY_ORDER,
} from '@/features/plans/types';
import type { Plan, PlanPrice } from '@/features/plans/types';

/**
 * The plan catalogue is read-only in the dashboard, which makes these helpers the
 * only plan logic in the app. They must never invent pricing: a price is whatever
 * the backend sent as `amount_minor` + `currency`, and an entitlement is whatever
 * the backend resolved. The tests pin the presentation rules that are easy to get
 * wrong — currency order, dropping inactive prices, and keeping unknown features
 * visible.
 */

function price(overrides: Partial<PlanPrice> & Pick<PlanPrice, 'currency'>): PlanPrice {
  return {
    public_id: `price_${overrides.currency}`,
    plan_id: 'plan_01',
    amount_minor: '1250',
    is_active: true,
    ...overrides,
  };
}

function plan(overrides: Partial<Plan> = {}): Plan {
  return {
    public_id: 'plan_01',
    code: 'monthly_pro',
    name_km: 'ប្រចាំខែ',
    name_en: 'Monthly',
    description_km: null,
    description_en: null,
    days: 30,
    is_active: true,
    prices: [price({ currency: 'USD' })],
    entitlements: {},
    ...overrides,
  };
}

describe('activePrices', () => {
  it('drops inactive prices', () => {
    const result = activePrices(
      plan({
        prices: [
          price({ currency: 'USD', is_active: true }),
          price({ currency: 'KHR', is_active: false }),
        ],
      }),
    );
    expect(result).toHaveLength(1);
    expect(result[0]?.currency).toBe('USD');
  });

  it('orders USD before KHR regardless of the API order', () => {
    const result = activePrices(
      plan({ prices: [price({ currency: 'KHR' }), price({ currency: 'USD' })] }),
    );
    expect(result.map((entry) => entry.currency)).toEqual([...PLAN_CURRENCY_ORDER]);
  });

  it('does not mutate the plan it was given', () => {
    const source = plan({ prices: [price({ currency: 'KHR' }), price({ currency: 'USD' })] });
    const before = source.prices.map((entry) => entry.currency);
    activePrices(source);
    expect(source.prices.map((entry) => entry.currency)).toEqual(before);
  });
});

describe('isPurchasable', () => {
  it('is true only for an active plan with at least one active price', () => {
    expect(isPurchasable(plan())).toBe(true);
    expect(isPurchasable(plan({ is_active: false }))).toBe(false);
    expect(isPurchasable(plan({ prices: [price({ currency: 'USD', is_active: false })] }))).toBe(
      false,
    );
    expect(isPurchasable(plan({ prices: [] }))).toBe(false);
  });
});

describe('entitlementRows', () => {
  it('renders quotas as quota rows and booleans as flags', () => {
    const rows = entitlementRows({ tutor_questions_per_day: 20, offline_reading: true });
    const quota = rows.find((row) => row.key === 'tutor_questions_per_day');
    const flag = rows.find((row) => row.key === 'offline_reading');
    expect(quota?.kind).toBe('quota');
    expect(quota?.value).toBe(20);
    expect(flag?.kind).toBe('flag');
  });

  it('sorts rows by key so the same plan always renders identically', () => {
    const rows = entitlementRows({ offline_reading: true, lessons_per_day: 5 });
    expect(rows.map((row) => row.key)).toEqual(['lessons_per_day', 'offline_reading']);
  });

  it('translates known keys and keeps unknown ones visible', () => {
    const rows = entitlementRows({ offline_reading: true, brand_new_feature: false });
    const known = rows.find((row) => row.key === 'offline_reading');
    const unknown = rows.find((row) => row.key === 'brand_new_feature');
    expect(known?.labelKey).toBe('plans.entitlements.offlineReading');
    // A new backend feature must not be hidden just because its label is missing.
    expect(unknown?.labelKey).toBeUndefined();
    expect(unknown?.key).toBe('brand_new_feature');
  });

  it('treats a false boolean as a rendered flag, not as an absent entitlement', () => {
    const rows = entitlementRows({ offline_reading: false });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.value).toBe(false);
  });
});

describe('entitlementValueKey', () => {
  it('maps flags to yes/no catalog keys and leaves quotas to the caller', () => {
    const [flag] = entitlementRows({ offline_reading: true });
    const quotaRow = entitlementRows({ lessons_per_day: 3 })[0];
    expect(flag ? entitlementValueKey(flag) : null).toBe('common.yes');
    expect(quotaRow ? entitlementValueKey(quotaRow) : null).toBeNull();
  });
});
