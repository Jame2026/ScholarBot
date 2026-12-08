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
  activateSubscriptionSchema,
  type ActivateSubscriptionInput,
} from '../schemas/subscription-schemas';

/**
 * Manually activates a subscription (e.g. a bank transfer confirmed by support).
 *
 * Sensitive: it grants paid access without a payment record, so it is admin-only,
 * requires a reason, and is written to `audit_logs` by the backend. The check
 * order is the same in every mutation: CSRF → session → permission → Zod → API →
 * revalidate.
 */
export async function activateSubscriptionAction(
  input: ActivateSubscriptionInput,
): Promise<ActionResult<AdminSubscription>> {
  const locale = await getAdminLocale();

  try {
    await assertMutationAllowed({ csrfToken: input?.csrfToken });
    const session = await requireRole('admin');
    assertCan(session.role, 'manage_billing');

    const parsed = activateSubscriptionSchema.safeParse(input);
    if (!parsed.success) {
      throw new ZodPayloadError(parsed.error.issues.map((issue) => issue.message));
    }

    const { client } = await requireServerApiClient([ADMIN_CACHE_TAGS.subscriptions]);
    const subscription = await client.admin.subscriptions.activate(parsed.data.subscriptionId, {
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
