import { z } from 'zod';

/**
 * Zod schema for refunds — the single source of truth for the refund contract.
 *
 * A refund is a money-moving, irreversible action, so the schema:
 *  - requires a reason (min length) that the backend writes to `audit_logs`;
 *  - requires the amount in **integer minor units** (never a float) and rejects
 *    anything ≤ 0 or non-integer, so `0.1 + 0.2`-style drift cannot reach a
 *    payment provider;
 *  - bounds the amount against the order's remaining refundable balance in a
 *    second step (`validateRefundAmount`), because that limit is data, not shape.
 *
 * The client dialog and the Server Action both validate with this module.
 */

export const REFUND_REASON_MIN_LENGTH = 10;
export const REFUND_REASON_MAX_LENGTH = 500;

export const refundReasonSchema = z
  .string()
  .trim()
  .min(REFUND_REASON_MIN_LENGTH, 'validation.minLength')
  .max(REFUND_REASON_MAX_LENGTH, 'validation.maxLength');

/**
 * Mirrors the API's `IntegerString` amount: the form sends a number, but a
 * pre-serialised string is accepted and coerced, then required to be a safe
 * integer.
 */
export const refundAmountMinorSchema = z
  .union([z.number(), z.string().trim().min(1)])
  .transform((value) => (typeof value === 'number' ? value : Number(value)))
  .refine((value) => Number.isSafeInteger(value), { message: 'validation.integer' })
  .refine((value) => value > 0, { message: 'validation.positive' });

export const refundOrderSchema = z.object({
  orderId: z.string().min(1, 'validation.required'),
  /** Omitted means "refund the full remaining amount" — resolved server-side. */
  amountMinor: refundAmountMinorSchema.optional(),
  reason: refundReasonSchema,
  csrfToken: z.string().min(1, 'validation.required'),
});

export type RefundOrderInput = z.input<typeof refundOrderSchema>;
export type RefundOrderValues = z.output<typeof refundOrderSchema>;

export type RefundAmountError = 'refund_amount_invalid' | 'validation.positive' | 'validation.max';

/**
 * Checks the requested amount against the remaining refundable balance.
 * Returns `null` when valid, otherwise the catalog key of the failure.
 */
export function validateRefundAmount(
  amountMinor: number | null | undefined,
  remainingMinor: number,
): RefundAmountError | null {
  if (amountMinor === null || amountMinor === undefined) {
    return 'refund_amount_invalid';
  }
  if (!Number.isSafeInteger(amountMinor)) {
    return 'refund_amount_invalid';
  }
  if (amountMinor <= 0) {
    return 'validation.positive';
  }
  if (amountMinor > remainingMinor) {
    return 'validation.max';
  }
  return null;
}
