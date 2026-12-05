'use server';

import { revalidatePath, updateTag } from 'next/cache';

import type { Lesson } from '@scholarbot/api-client';

import { ADMIN_CACHE_TAGS, requireServerApiClient } from '@/server/api';
import { assertMutationAllowed } from '@/server/csrf';
import { actionFailure, actionSuccess, ZodPayloadError, type ActionResult } from '@/shared/lib/errors';
import { getAdminLocale } from '@/i18n/request';
import { assertCan } from '@/shared/lib/permissions';
import { requireRole } from '@/server/session';
import { publishLessonSchema, type PublishLessonInput } from '../schemas/lesson-schemas';

/**
 * Publishes a lesson.
 *
 * Content review is admin-only (`support` may read): publishing Khmer lesson
 * content is a product decision, not a support action. The client always sends a
 * reason, which the action forwards so the backend's `audit_logs` row records why
 * the content went live.
 */
export async function publishLessonAction(
  input: PublishLessonInput,
): Promise<ActionResult<Lesson>> {
  const locale = await getAdminLocale();

  try {
    await assertMutationAllowed({ csrfToken: input?.csrfToken });
    const session = await requireRole('admin');
    assertCan(session.role, 'manage_content');

    const parsed = publishLessonSchema.safeParse(input);
    if (!parsed.success) {
      throw new ZodPayloadError(parsed.error.issues.map((issue) => issue.message));
    }

    const { client } = await requireServerApiClient([ADMIN_CACHE_TAGS.lessons]);
    const lesson = await client.admin.lessons.publish(parsed.data.lessonId, {
      reason: parsed.data.reason,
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
