import { describe, expect, it } from 'vitest';

import { isRefundable, refundableMinor } from './types';

const paid = { status: 'paid' as const, amount_minor: 300 };

describe('refundableMinor', () => {
  it('is the full amount when nothing was refunded', () => {
    expect(refundableMinor({ ...paid, refunds: [] })).toBe(300);
  });

  it('subtracts prior refunds but ignores failed ones', () => {
    expect(
      refundableMinor({
        ...paid,
        refunds: [
          { amount_minor: 100, status: 'succeeded' },
          { amount_minor: 150, status: 'failed' },
        ],
      }),
    ).toBe(200);
  });

  it('never goes below zero', () => {
    expect(refundableMinor({ ...paid, refunds: [{ amount_minor: 500, status: 'succeeded' }] })).toBe(0);
  });
});

describe('isRefundable', () => {
  it('allows only paid orders with money left to return', () => {
    expect(isRefundable({ ...paid, refunds: [] })).toBe(true);
    expect(isRefundable({ ...paid, status: 'awaiting_payment', refunds: [] })).toBe(false);
    expect(isRefundable({ ...paid, refunds: [{ amount_minor: 300, status: 'succeeded' }] })).toBe(false);
  });
});
