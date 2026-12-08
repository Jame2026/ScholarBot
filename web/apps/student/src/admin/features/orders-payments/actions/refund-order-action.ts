'use server';

import { revalidatePath, updateTag } from 'next/cache';

import type { Refund } from '@scholarbot/api-client';

import { ADMIN_CACHE_TAGS, requireServerApiClient } from '@admin/server/api';
import { assertMutationAllowed } from '@admin/server/csrf';
import { requireRole } from '@admin/server/session';
import { getAdminLocale } from '@admin/i18n/request';
import { ADMIN_ROUTES } from '@admin/shared/constants/routes';
import { actionFailure, actionSuccess, ZodPayloadError, type ActionResult } from '@admin/shared/lib/errors';
import { assertCan } from '@admin/shared/lib/permissions';
import { refundOrderSchema, validateRefundAmount } from '../schemas/refund-schemas';
import { refundableMinor } from '../types';

/**
 * Refunds a paid order. The remaining refundable amount is re-read from the
 * backend here, never trusted from the browser; the backend re-checks
 * `refund:create` and audits the reason.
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

    const { client } = await requireServerApiClient([ADMIN_CACHE_TAGS.orders]);
    const order = await client.admin.orders.get(parsed.data.orderId);
    if (order.status !== 'paid') {
      throw new ZodPayloadError(['refund_not_allowed']);
    }

    const remainingMinor = refundableMinor({ amount_minor: order.amount_minor, refunds: order.refunds ?? [] });
    if (remainingMinor <= 0) {
      throw new ZodPayloadError(['refund_amount_invalid']);
    }
    const requestedMinor = parsed.data.amountMinor ?? remainingMinor;
    const amountError = validateRefundAmount(requestedMinor, remainingMinor);
    if (amountError) {
      throw new ZodPayloadError([amountError]);
    }

    const refund = await client.admin.orders.refund(parsed.data.orderId, {
      amount_minor: requestedMinor,
      reason: parsed.data.reason,
    });

    updateTag(ADMIN_CACHE_TAGS.orders);
    updateTag(ADMIN_CACHE_TAGS.overview);
    updateTag(ADMIN_CACHE_TAGS.auditLog);
    revalidatePath(ADMIN_ROUTES.orders);
    revalidatePath(ADMIN_ROUTES.order(parsed.data.orderId));
    revalidatePath(ADMIN_ROUTES.home);

    return actionSuccess(refund);
  } catch (error) {
    return actionFailure(error, locale);
  }
}
