import 'server-only'

import { unstable_cache } from 'next/cache'

import type { Chapter, Grade, Lesson, LessonDetail, Subject } from '@scholarbot/api-client'

import { CATALOG_REVALIDATE_SECONDS, getPublicApiClient } from '@/server/api'

import type { ChapterWithLessons, LessonReaderData } from '../types'
import { lessonTags } from './keys'

/**
 * Server-side lesson catalog reads. The catalog is public and shared by every
 * student, so each read is cached under the `lessons` tag with the anonymous
 * client captured in the closure (no user identity in the cache key).
 */

const publicApi = getPublicApiClient()
const cacheOptions = { tags: [lessonTags.all], revalidate: CATALOG_REVALIDATE_SECONDS }

/** All grades. */
export const getGrades = unstable_cache(
  async (): Promise<Grade[]> => publicApi.catalog.grades(),
  ['student:catalog:grades'],
  cacheOptions,
)

/** All subjects. */
export const getSubjects = unstable_cache(
  async (): Promise<Subject[]> => publicApi.catalog.subjects(),
  ['student:catalog:subjects'],
  cacheOptions,
)

/** Chapters of one grade + subject curriculum. */
export const getChapters = unstable_cache(
  async (gradeId: string, subjectId: string): Promise<Chapter[]> =>
    publicApi.catalog.chapters(gradeId, subjectId),
  ['student:catalog:chapters'],
  cacheOptions,
)

/** Published lessons of a chapter, in curriculum order. */
export const getLessons = unstable_cache(
  async (chapterId: string): Promise<Lesson[]> => {
    const page = await publicApi.catalog.lessons({ chapter_id: chapterId, per_page: 100 })
    return page.data
  },
  ['student:catalog:lessons'],
  cacheOptions,
)

/** A single published lesson with its sections; null when missing or unpublished. */
export const getLessonDetail = unstable_cache(
  async (lessonId: string): Promise<LessonDetail | null> => {
    try {
      return await publicApi.catalog.lesson(lessonId)
    } catch {
      return null
    }
  },
  ['student:catalog:lesson'],
  cacheOptions,
)

/** The chapters of a curriculum, each with its published lessons. */
export async function getCurriculum(
  gradeId: string,
  subjectId: string,
): Promise<ChapterWithLessons[]> {
  const chapters = await getChapters(gradeId, subjectId)
  const lessons = await Promise.all(chapters.map((chapter) => getLessons(chapter.id)))
  return chapters.map((chapter, index) => ({ chapter, lessons: lessons[index] ?? [] }))
}

/**
 * The reader payload. The route already carries the subject and chapter ids;
 * resolving their names is best-effort so a lesson still renders without them.
 */
export async function getLessonReaderData(
  lessonId: string,
  subjectId: string,
  gradeId: string | null,
): Promise<LessonReaderData | null> {
  const lesson = await getLessonDetail(lessonId)
  if (!lesson) {
    return null
  }

  const [subjects, siblings] = await Promise.all([
    getSubjects().catch(() => [] as Subject[]),
    gradeId
      ? getCurriculum(gradeId, subjectId).catch(() => [] as ChapterWithLessons[])
      : Promise.resolve([] as ChapterWithLessons[]),
  ])

  const subject = subjects.find((item) => item.id === subjectId) ?? null
  const chapter = siblings.find((item) => item.chapter.id === lesson.chapter_id)?.chapter ?? null
  const ordered = siblings.flatMap((item) =>
    item.lessons.map((entry) => ({ chapterId: item.chapter.id, lesson: entry })),
  )
  const index = ordered.findIndex((entry) => entry.lesson.id === lesson.id)

  return {
    lesson,
    chapter,
    subject,
    previous: index > 0 ? (ordered[index - 1] ?? null) : null,
    next: index >= 0 ? (ordered[index + 1] ?? null) : null,
  }
}

/** Finds a lesson's reader route ids within a grade; null when it is not published there. */
export async function findLessonRoute(
  gradeId: string,
  lessonId: string,
): Promise<{ subjectId: string; chapterId: string } | null> {
  const subjects = await getSubjects()
  for (const subject of subjects) {
    const curriculum = await getCurriculum(gradeId, subject.id).catch(() => [])
    const hit = curriculum.find((entry) => entry.lessons.some((lesson) => lesson.id === lessonId))
    if (hit) return { subjectId: subject.id, chapterId: hit.chapter.id }
  }
  return null
}
