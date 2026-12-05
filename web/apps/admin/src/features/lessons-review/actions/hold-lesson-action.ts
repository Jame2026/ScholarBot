'use server';

import { revalidatePath, updateTag } from 'next/cache';

import type { Lesson } from '@scholarbot/api-client';

import { ADMIN_CACHE_TAGS, requireServerApiClient } from '@/server/api';
import { assertMutationAllowed } from '@/server/csrf';
import { actionFailure, actionSuccess, ZodPayloadError, type ActionResult } from '@/shared/lib/errors';
import { getAdminLocale } from '@/i18n/request';
import { assertCan } from '@/shared/lib/permissions';
import { requireRole } from '@/server/session';
import { holdLessonSchema, type HoldLessonInput } from '../schemas/lesson-schemas';

/**
 * Takes a published lesson back out of view ("hold").
 *
 * Modelled as a review rejection: the admin API's review endpoint takes
 * `action: 'reject' | 'approve'` with optional notes, and rejecting content is how
 * a published lesson is pulled back for rework. The reason is required here so the
 * audit trail explains the removal.
 */
export async function holdLessonAction(input: HoldLessonInput): Promise<ActionResult<Lesson>> {
  const locale = await getAdminLocale();

  try {
    await assertMutationAllowed({ csrfToken: input?.csrfToken });
    const session = await requireRole('admin');
    assertCan(session.role, 'manage_content');

    const parsed = holdLessonSchema.safeParse(input);
    if (!parsed.success) {
      throw new ZodPayloadError(parsed.error.issues.map((issue) => issue.message));
    }

    const { client } = await requireServerApiClient([ADMIN_CACHE_TAGS.lessons]);
    const lesson = await client.admin.lessons.review(parsed.data.lessonId, {
      action: 'reject',
      notes: parsed.data.reason,
    });

    updateTag(ADMIN_CACHE_TAGS.lessons);
    updateTag(ADMIN_CACHE_TAGS.overview);
    revalidatePath('/lessons-review');
    revalidatePath(`/content/${parsed.data.lessonId}`);

    return actionSuccess(lesson);
  } catch (error) {
    return actionFailure(error, locale);
  }
}
