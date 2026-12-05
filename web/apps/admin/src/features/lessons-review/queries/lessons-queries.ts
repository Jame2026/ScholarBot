import type { Lesson, LessonDetail } from '@scholarbot/api-client';

import { ADMIN_CACHE_TAGS, requireServerApiClient } from '@/server/api';
import { toApiListParams, type LessonListQuery } from '@/shared/lib/filters';

/** Server-side lesson queries for the content review workflow. */

export interface LessonsPage {
  lessons: Lesson[];
  total: number;
  totalPages: number;
  page: number;
  perPage: number;
}

export async function listLessons(query: LessonListQuery): Promise<LessonsPage> {
  const { client } = await requireServerApiClient([ADMIN_CACHE_TAGS.lessons]);
  const response = await client.admin.lessons.list(toApiListParams(query));
  return {
    lessons: response.data,
    total: response.meta.total,
    totalPages: Math.max(1, response.meta.total_pages),
    page: response.meta.page,
    perPage: response.meta.per_page,
  };
}

/** Returns `null` for a 404 so the route can call `notFound()`. */
export async function getLesson(lessonId: string): Promise<LessonDetail | null> {
  const { client } = await requireServerApiClient([ADMIN_CACHE_TAGS.lessons]);
  try {
    return await client.admin.lessons.get(lessonId);
  } catch (error) {
    if (isNotFoundError(error)) {
      return null;
    }
    throw error;
  }
}

function isNotFoundError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false;
  }
  const candidate = error as { status?: unknown; code?: unknown };
  return candidate.status === 404 || candidate.code === 'not_found';
}
