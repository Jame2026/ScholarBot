'use server';

import { revalidatePath, updateTag } from 'next/cache';

import type { IngestionRunDetail } from '@scholarbot/api-client';

import { ADMIN_CACHE_TAGS, requireServerApiClient } from '@/server/api';
import { assertMutationAllowed } from '@/server/csrf';
import { actionFailure, actionSuccess, ZodPayloadError, type ActionResult } from '@/shared/lib/errors';
import { getAdminLocale } from '@/i18n/request';
import { assertCan } from '@/shared/lib/permissions';
import { requireRole } from '@/server/session';
import {
  refreshIngestionSchema,
  type RefreshIngestionInput,
} from '../schemas/ingestion-schemas';

/**
 * Re-reads an ingestion run and invalidates its cached view.
 *
 * Runs are executed by the worker, so this is a read-refresh rather than a
 * mutation — but it is still a staff-initiated server action, so it takes the same
 * CSRF + role path. Returning the fresh run lets the detail page confirm the count
 * it just revalidated.
 */
export async function refreshIngestionRunAction(
  input: RefreshIngestionInput,
): Promise<ActionResult<IngestionRunDetail>> {
  const locale = await getAdminLocale();

  try {
    await assertMutationAllowed({ csrfToken: input?.csrfToken });
    const session = await requireRole('admin', 'support');
    assertCan(session.role, 'view_operations');

    const parsed = refreshIngestionSchema.safeParse(input);
    if (!parsed.success) {
      throw new ZodPayloadError(parsed.error.issues.map((issue) => issue.message));
    }

    const { client } = await requireServerApiClient([ADMIN_CACHE_TAGS.ingestion]);
    const run = await client.admin.ingestionRuns.get(parsed.data.runId);

    updateTag(ADMIN_CACHE_TAGS.ingestion);
    revalidatePath('/ingestion');
    revalidatePath(`/ingestion/${parsed.data.runId}`);

    return actionSuccess(run);
  } catch (error) {
    return actionFailure(error, locale);
  }
}
