import { describe, expect, it } from 'vitest';

import {
  REFUND_REASON_MIN_LENGTH,
  refundAmountMinorSchema,
  refundOrderSchema,
  validateRefundAmount,
} from '@/features/orders/schemas/refundSchemas';

/**
 * The refund schema is the money guard for the highest-risk admin action.
 * These tests encode the rules that must hold no matter which caller (dialog,
 * action, future API surface) uses it: a reason is mandatory, the amount is a
 * positive safe integer in minor units, and it never exceeds the refundable
 * remainder.
 */
describe('refundOrderSchema', () => {
  const validInput = {
    orderId: 'ord_01',
    reason: 'Duplicate charge reported by the student',
    csrfToken: 'csrf-token',
  };

  it('accepts a well-formed refund without an amount (full refund)', () => {
    const parsed = refundOrderSchema.safeParse(validInput);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.amountMinor).toBeUndefined();
      expect(parsed.data.orderId).toBe('ord_01');
    }
  });

  it('requires a reason of at least the documented minimum length', () => {
    const parsed = refundOrderSchema.safeParse({ ...validInput, reason: 'short' });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues[0]?.message).toBe('validation.minLength');
      expect(REFUND_REASON_MIN_LENGTH).toBeGreaterThan('short'.length);
    }
  });

  it('rejects a reason that is only whitespace', () => {
    const parsed = refundOrderSchema.safeParse({ ...validInput, reason: '            ' });
    expect(parsed.success).toBe(false);
  });

  it('rejects an over-long reason instead of truncating it', () => {
    const parsed = refundOrderSchema.safeParse({ ...validInput, reason: 'a'.repeat(501) });
    expect(parsed.success).toBe(false);
  });

  it('requires an order id and a CSRF token', () => {
    expect(refundOrderSchema.safeParse({ ...validInput, orderId: '' }).success).toBe(false);
    expect(refundOrderSchema.safeParse({ ...validInput, csrfToken: '' }).success).toBe(false);
  });

  it('accepts an integer amount in minor units', () => {
    const parsed = refundOrderSchema.safeParse({ ...validInput, amountMinor: 1250 });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.amountMinor).toBe(1250);
    }
  });

  it('coerces a numeric string amount (the API type is IntegerString)', () => {
    const parsed = refundOrderSchema.safeParse({ ...validInput, amountMinor: '1250' });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.amountMinor).toBe(1250);
    }
  });

  it('rejects fractional minor units so no float can reach a provider', () => {
    const parsed = refundOrderSchema.safeParse({ ...validInput, amountMinor: 12.5 });
    expect(parsed.success).toBe(false);
  });

  it('rejects zero and negative amounts', () => {
    expect(refundOrderSchema.safeParse({ ...validInput, amountMinor: 0 }).success).toBe(false);
    expect(refundOrderSchema.safeParse({ ...validInput, amountMinor: -100 }).success).toBe(false);
  });

  it('rejects an amount that is not a number at all', () => {
    expect(refundOrderSchema.safeParse({ ...validInput, amountMinor: '12.50' }).success).toBe(
      false,
    );
  });
});

describe('refundAmountMinorSchema', () => {
  it('requires a safe integer', () => {
    expect(refundAmountMinorSchema.safeParse(Number.MAX_SAFE_INTEGER + 2).success).toBe(false);
    expect(refundAmountMinorSchema.safeParse(1).success).toBe(true);
  });
});

describe('validateRefundAmount', () => {
  it('accepts an amount within the refundable remainder', () => {
    expect(validateRefundAmount(500, 1500)).toBeNull();
  });

  it('accepts the exact remainder (full refund)', () => {
    expect(validateRefundAmount(1500, 1500)).toBeNull();
  });

  it('rejects an amount above the remainder', () => {
    expect(validateRefundAmount(1501, 1500)).toBe('validation.max');
  });

  it('rejects zero, negatives and non-integers', () => {
    expect(validateRefundAmount(0, 1500)).toBe('validation.positive');
    expect(validateRefundAmount(-5, 1500)).toBe('validation.positive');
    expect(validateRefundAmount(10.5, 1500)).toBe('refund_amount_invalid');
  });

  it('rejects a missing amount', () => {
    expect(validateRefundAmount(undefined, 1500)).toBe('refund_amount_invalid');
    expect(validateRefundAmount(null, 1500)).toBe('refund_amount_invalid');
  });

  it('rejects anything when nothing remains refundable', () => {
    expect(validateRefundAmount(1, 0)).toBe('validation.max');
  });
});
