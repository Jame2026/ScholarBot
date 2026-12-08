import { describe, expect, it } from 'vitest';

import {
  entitlementRows,
  entitlementValueKey,
  isPurchasable,
  sortedPrices,
  type CatalogPlan,
  type CatalogPlanPrice,
} from '@admin/features/plans/types';

/**
 * The plan catalogue is read-only in the dashboard. These helpers only shape what
 * the backend sent: a price is `amount_minor` + `currency`, an entitlement is
 * whatever the backend resolved.
 */

function price(overrides: Partial<CatalogPlanPrice> = {}): CatalogPlanPrice {
  return {
    id: '1',
    currency: 'USD',
    amount_minor: 300,
    interval: 'month',
    interval_count: 1,
    ...overrides,
  };
}

function plan(overrides: Partial<CatalogPlan> = {}): CatalogPlan {
  return {
    id: '2',
    code: 'pro',
    name_km: 'ប្រូ',
    name_en: 'Pro',
    tier: 'pro',
    prices: [price()],
    entitlements: { limits: {}, flags: {}, scopes: {} },
    ...overrides,
  };
}

describe('sortedPrices', () => {
  it('orders USD before KHR regardless of the API order', () => {
    const result = sortedPrices(plan({ prices: [price({ currency: 'KHR' }), price({ currency: 'USD' })] }));
    expect(result.map((entry) => entry.currency)).toEqual(['USD', 'KHR']);
  });

  it('orders shorter billing intervals first', () => {
    const result = sortedPrices(
      plan({ prices: [price({ id: 'q', interval: 'quarter' }), price({ id: 'm', interval: 'month' })] }),
    );
    expect(result.map((entry) => entry.id)).toEqual(['m', 'q']);
  });

  it('does not mutate the plan it was given', () => {
    const source = plan({ prices: [price({ currency: 'KHR' }), price({ currency: 'USD' })] });
    sortedPrices(source);
    expect(source.prices.map((entry) => entry.currency)).toEqual(['KHR', 'USD']);
  });
});

describe('isPurchasable', () => {
  it('is true only when the plan carries a price', () => {
    expect(isPurchasable(plan())).toBe(true);
    expect(isPurchasable(plan({ prices: [] }))).toBe(false);
  });
});

describe('entitlementRows', () => {
  it('flattens limits, flags and scopes into typed rows', () => {
    const rows = entitlementRows({
      limits: { ai_questions_per_day: 20 },
      flags: { channel_access: true },
      scopes: { lesson_access: 'full' },
    });
    expect(rows.find((row) => row.key === 'ai_questions_per_day')).toMatchObject({ kind: 'quota', value: 20 });
    expect(rows.find((row) => row.key === 'channel_access')).toMatchObject({ kind: 'flag', value: true });
    expect(rows.find((row) => row.key === 'lesson_access')).toMatchObject({ kind: 'scope', value: 'full' });
  });

  it('sorts rows by key so the same plan always renders identically', () => {
    const rows = entitlementRows({ limits: { ai_questions_per_day: 3 }, flags: { channel_access: false } });
    expect(rows.map((row) => row.key)).toEqual(['ai_questions_per_day', 'channel_access']);
  });

  it('translates known keys and keeps unknown ones visible', () => {
    const rows = entitlementRows({ flags: { channel_access: true, brand_new_feature: false } });
    expect(rows.find((row) => row.key === 'channel_access')?.labelKey).toBe('plans.entitlements.channelAccess');
    // A new backend feature must not be hidden just because its label is missing.
    expect(rows.find((row) => row.key === 'brand_new_feature')?.labelKey).toBeUndefined();
  });

  it('treats a false flag as a rendered row, and tolerates missing groups', () => {
    expect(entitlementRows({ flags: { channel_access: false } })).toHaveLength(1);
    expect(entitlementRows({})).toEqual([]);
  });
});

describe('entitlementValueKey', () => {
  it('maps flags to yes/no catalog keys and leaves quotas and scopes to the caller', () => {
    const rows = entitlementRows({
      limits: { ai_questions_per_day: 3 },
      flags: { channel_access: true },
      scopes: { lesson_access: 'basic' },
    });
    const byKey = (key: string) => rows.find((row) => row.key === key)!;
    expect(entitlementValueKey(byKey('channel_access'))).toBe('common.yes');
    expect(entitlementValueKey(byKey('ai_questions_per_day'))).toBeNull();
    expect(entitlementValueKey(byKey('lesson_access'))).toBeNull();
  });
});
