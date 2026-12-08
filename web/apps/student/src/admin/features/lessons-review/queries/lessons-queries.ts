import type { AdminLesson, AdminLessonDetail } from '@scholarbot/api-client';

import { ADMIN_CACHE_TAGS, requireServerApiClient } from '@admin/server/api';
import { isNotFoundError } from '@admin/shared/lib/errors';
import type { LessonStatusFilter } from '@admin/shared/lib/filters';

export interface LessonsPage {
  lessons: AdminLesson[];
  total: number;
  totalPages: number;
}

export interface LessonQueueQuery {
  page: number;
  per_page: number;
  status?: LessonStatusFilter;
  q?: string;
}

export async function listLessons(query: LessonQueueQuery): Promise<LessonsPage> {
  const { client } = await requireServerApiClient([ADMIN_CACHE_TAGS.lessons]);
  const response = await client.admin.lessons.list(query);
  return {
    lessons: response.data,
    total: response.meta.total,
    totalPages: Math.max(1, response.meta.total_pages),
  };
}

/** Returns `null` for a 404 so the route can call `notFound()`. */
export async function getLesson(lessonId: string): Promise<AdminLessonDetail | null> {
  const { client } = await requireServerApiClient([ADMIN_CACHE_TAGS.lessons]);
  try {
    const lesson = await client.admin.lessons.get(lessonId);
    return { ...lesson, sections: lesson.sections ?? [] };
  } catch (error) {
    if (isNotFoundError(error)) {
      return null;
    }
    throw error;
  }
}
