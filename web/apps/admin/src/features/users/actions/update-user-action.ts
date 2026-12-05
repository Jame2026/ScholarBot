'use server';

import { revalidatePath, updateTag } from 'next/cache';

import type { AdminUser } from '@scholarbot/api-client';

import { ADMIN_CACHE_TAGS, requireServerApiClient } from '@/server/api';
import { assertMutationAllowed } from '@/server/csrf';
import { actionFailure, actionSuccess, ZodPayloadError, type ActionResult } from '@/shared/lib/errors';
import { getAdminLocale } from '@/i18n/request';
import { assertCan } from '@/shared/lib/permissions';
import { requireRole } from '@/server/session';
import { updateUserSchema, type UpdateUserInput } from '../schemas/user-schemas';

/**
 * Updates a user's role or status.
 *
 * Order of operations is deliberate and repeated in every sensitive action:
 *  1. CSRF double-submit + Origin check (cheap rejection of cross-site posts);
 *  2. session re-check and a second role check (the proxy is only defence in
 *     depth — actions are independently reachable);
 *  3. permission assertion for this specific operation;
 *  4. Zod validation of the payload;
 *  5. backend call (the backend is the authority and writes `audit_logs`);
 *  6. `revalidatePath`/`revalidateTag` so the list and detail re-render.
 */
export async function updateUserAction(input: UpdateUserInput): Promise<ActionResult<AdminUser>> {
  const locale = await getAdminLocale();

  try {
    await assertMutationAllowed({ csrfToken: input?.csrfToken });
    const session = await requireRole('admin');
    assertCan(session.role, 'manage_users');

    const parsed = updateUserSchema.safeParse(input);
    if (!parsed.success) {
      throw new ZodPayloadError(parsed.error.issues.map((issue) => issue.message));
    }

    const { client } = await requireServerApiClient([ADMIN_CACHE_TAGS.users]);
    const updated = await client.admin.users.update(parsed.data.userId, {
      role: parsed.data.role,
      status: parsed.data.status,
      note: parsed.data.reason,
    });

    updateTag(ADMIN_CACHE_TAGS.users);
    revalidatePath('/users');
    revalidatePath(`/users/${parsed.data.userId}`);
    revalidatePath('/');

    return actionSuccess(updated);
  } catch (error) {
    return actionFailure(error, locale);
  }
}
