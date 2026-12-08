'use server';

import { revalidatePath, updateTag } from 'next/cache';

import type { AdminSubscription } from '@scholarbot/api-client';

import { ADMIN_CACHE_TAGS, requireServerApiClient } from '@admin/server/api';
import { assertMutationAllowed } from '@admin/server/csrf';
import { actionFailure, actionSuccess, ZodPayloadError, type ActionResult } from '@admin/shared/lib/errors';
import { getAdminLocale } from '@admin/i18n/request';
import { assertCan } from '@admin/shared/lib/permissions';
import { requireRole } from '@admin/server/session';
import {
  cancelSubscriptionSchema,
  type CancelSubscriptionInput,
} from '../schemas/subscription-schemas';

/**
 * Cancels a subscription on the customer's behalf.
 *
 * Sensitive: it removes access, so it is admin-only, requires a reason and is
 * audited. The backend decides whether the cancellation is immediate or at period
 * end; the UI never re-implements that rule.
 */
export async function cancelSubscriptionAction(
  input: CancelSubscriptionInput,
): Promise<ActionResult<AdminSubscription>> {
  const locale = await getAdminLocale();

  try {
    await assertMutationAllowed({ csrfToken: input?.csrfToken });
    const session = await requireRole('admin');
    assertCan(session.role, 'manage_billing');

    const parsed = cancelSubscriptionSchema.safeParse(input);
    if (!parsed.success) {
      throw new ZodPayloadError(parsed.error.issues.map((issue) => issue.message));
    }

    const { client } = await requireServerApiClient([ADMIN_CACHE_TAGS.subscriptions]);
    const subscription = await client.admin.subscriptions.cancel(parsed.data.subscriptionId, {
      reason: parsed.data.reason,
    });

    updateTag(ADMIN_CACHE_TAGS.subscriptions);
    updateTag(ADMIN_CACHE_TAGS.overview);
    revalidatePath('/subscriptions');
    revalidatePath('/');
    revalidatePath('/users');

    return actionSuccess(subscription);
  } catch (error) {
    return actionFailure(error, locale);
  }
}
