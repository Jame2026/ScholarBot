'use server';

import { revalidatePath, updateTag } from 'next/cache';

import { ADMIN_CACHE_TAGS, requireServerApiClient } from '@/server/api';
import { assertMutationAllowed } from '@/server/csrf';
import { requireRole } from '@/server/session';
import { getAdminLocale } from '@/i18n/request';
import { ADMIN_ROUTES } from '@/shared/constants/routes';
import { actionFailure, actionSuccess, ZodPayloadError, type ActionResult } from '@/shared/lib/errors';
import { assertCan } from '@/shared/lib/permissions';
import { changeRoleSchema, type ChangeRoleInput } from '../schemas/user-schemas';

/** Grants or revokes one staff role; the backend checks `role:assign` and audits it. */
export async function changeRoleAction(input: ChangeRoleInput): Promise<ActionResult<null>> {
  const locale = await getAdminLocale();

  try {
    await assertMutationAllowed({ csrfToken: input?.csrfToken });
    const session = await requireRole('admin');
    assertCan(session.role, 'manage_users');

    const parsed = changeRoleSchema.safeParse(input);
    if (!parsed.success) {
      throw new ZodPayloadError(parsed.error.issues.map((issue) => issue.message));
    }
    const { userId, role, grant, reason } = parsed.data;

    const { client } = await requireServerApiClient([ADMIN_CACHE_TAGS.users]);
    if (grant) {
      await client.admin.users.grantRole(userId, role, { reason });
    } else {
      await client.admin.users.revokeRole(userId, role, { reason });
    }

    updateTag(ADMIN_CACHE_TAGS.users);
    updateTag(ADMIN_CACHE_TAGS.auditLog);
    revalidatePath(ADMIN_ROUTES.users);
    revalidatePath(ADMIN_ROUTES.user(userId));

    return actionSuccess(null);
  } catch (error) {
    return actionFailure(error, locale);
  }
}
