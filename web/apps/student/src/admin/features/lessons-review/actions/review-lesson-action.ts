'use server';

import { revalidatePath, updateTag } from 'next/cache';

import { ADMIN_CACHE_TAGS, requireServerApiClient } from '@admin/server/api';
import { assertMutationAllowed } from '@admin/server/csrf';
import { requireRole } from '@admin/server/session';
import { getAdminLocale } from '@admin/i18n/request';
import { ADMIN_ROUTES } from '@admin/shared/constants/routes';
import { actionFailure, actionSuccess, ZodPayloadError, type ActionResult } from '@admin/shared/lib/errors';
import { assertCan } from '@admin/shared/lib/permissions';
import { reviewLessonSchema, type ReviewLessonInput } from '../schemas/lesson-schemas';

/**
 * Publishes a draft or moves a published lesson back to draft. The reason is
 * required and lands in the backend audit log; the backend re-checks
 * `lesson:publish` / `lesson:unpublish`.
 */
export async function reviewLessonAction(input: ReviewLessonInput): Promise<ActionResult<null>> {
  const locale = await getAdminLocale();

  try {
    await assertMutationAllowed({ csrfToken: input?.csrfToken });
    const session = await requireRole('admin');
    assertCan(session.role, 'manage_content');

    const parsed = reviewLessonSchema.safeParse(input);
    if (!parsed.success) {
      throw new ZodPayloadError(parsed.error.issues.map((issue) => issue.message));
    }

    const { client } = await requireServerApiClient([ADMIN_CACHE_TAGS.lessons]);
    await client.admin.lessons.review(parsed.data.lessonId, {
      publish: parsed.data.publish,
      reason: parsed.data.reason,
    });

    updateTag(ADMIN_CACHE_TAGS.lessons);
    updateTag(ADMIN_CACHE_TAGS.overview);
    revalidatePath(ADMIN_ROUTES.lessonsReview);
    revalidatePath(ADMIN_ROUTES.lessonReview(parsed.data.lessonId));

    return actionSuccess(null);
  } catch (error) {
    return actionFailure(error, locale);
  }
}
