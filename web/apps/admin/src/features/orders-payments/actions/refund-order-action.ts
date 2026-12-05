'use server';

import { revalidatePath, updateTag } from 'next/cache';

import type { Refund } from '@scholarbot/api-client';

import { ADMIN_CACHE_TAGS, requireServerApiClient } from '@/server/api';
import { assertMutationAllowed } from '@/server/csrf';
import { actionFailure, actionSuccess, ZodPayloadError, type ActionResult } from '@/shared/lib/errors';
import { getAdminLocale } from '@/i18n/request';
import { toMinorValue } from '@/shared/lib/money';
import { assertCan } from '@/shared/lib/permissions';
import { requireRole } from '@/server/session';
import { refundOrderSchema, validateRefundAmount } from '../schemas/refund-schemas';

/**
 * Refunds an order (fully or partially).
 *
 * This is the highest-risk admin action in the dashboard, so it is the most
 * defensive:
 *  1. CSRF double-submit + strict Origin check;
 *  2. `requireRole('admin')` — support may *see* orders but never move money;
 *  3. explicit billing permission assertion;
 *  4. Zod validation of the reason and the integer minor-unit amount;
 *  5. the order is re-read from the backend and the requested amount is bounded by
 *     the *server's* remaining refundable balance, never by a number the browser
 *     supplied;
 *  6. only then is the refund created, and the affected paths are revalidated.
 *
 * The client dialog mirrors steps 4–5 for fast feedback but holds no authority.
 */
export async function refundOrderAction(input: {
  orderId: string;
  amountMinor?: number;
  reason: string;
  csrfToken: string;
}): Promise<ActionResult<Refund>> {
  const locale = await getAdminLocale();

  try {
    await assertMutationAllowed({ csrfToken: input?.csrfToken });
    const session = await requireRole('admin');
    assertCan(session.role, 'manage_billing');

    const parsed = refundOrderSchema.safeParse(input);
    if (!parsed.success) {
      throw new ZodPayloadError(parsed.error.issues.map((issue) => issue.message));
    }

    const { client } = await requireServerApiClient([
      ADMIN_CACHE_TAGS.orders,
      ADMIN_CACHE_TAGS.payments,
    ]);

    const order = await client.admin.orders.get(parsed.data.orderId);

    if (order.status !== 'paid') {
      throw new ZodPayloadError(['refund_not_allowed']);
    }

    const orderAmountMinor = toMinorValue(order.amount_minor) ?? 0;
    const alreadyRefundedMinor = order.refunds.reduce(
      (total, refund) => total + (toMinorValue(refund.amount_minor) ?? 0),
      0,
    );
    const remainingMinor = Math.max(0, orderAmountMinor - alreadyRefundedMinor);

    if (remainingMinor <= 0) {
      throw new ZodPayloadError(['refund_amount_invalid']);
    }

    const requestedMinor = parsed.data.amountMinor ?? remainingMinor;
    const amountError = validateRefundAmount(requestedMinor, remainingMinor);
    if (amountError) {
      throw new ZodPayloadError([amountError]);
    }

    const refund = await client.admin.orders.refund(parsed.data.orderId, {
      // The client types the amount as `IntegerString`; the API accepts the exact
      // integer we validated above.
      amount_minor: String(requestedMinor),
      reason: parsed.data.reason,
    });

    updateTag(ADMIN_CACHE_TAGS.orders);
    updateTag(ADMIN_CACHE_TAGS.payments);
    updateTag(ADMIN_CACHE_TAGS.overview);
    revalidatePath('/orders');
    revalidatePath(`/orders/${parsed.data.orderId}`);
    revalidatePath('/users');
    revalidatePath('/');

    return actionSuccess(refund);
  } catch (error) {
    return actionFailure(error, locale);
  }
}
