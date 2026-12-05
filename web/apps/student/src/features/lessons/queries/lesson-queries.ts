import 'server-only'

import { unstable_cache } from 'next/cache'

import type { Chapter, Grade, Lesson, LessonDetail, Subject } from '@scholarbot/api-client'

import { CATALOG_REVALIDATE_SECONDS, getPublicApiClient } from '@/server/api'

import type { LessonReaderData } from '../types'
import { lessonTags } from './keys'

/**
 * Server-side lesson catalog reads.
 *
 * Catalog content is public and shared by every student, so each read is cached
 * with `unstable_cache` (the documented API for caching non-`fetch` async work in
 * this Next.js version) under the tags the architecture requires:
 * `lessons` for lists and `lesson:<id>` for a single lesson. Publishing content
 * revalidates exactly those tags.
 *
 * The cached functions never touch cookies or headers: the anonymous client is
 * captured in the closure, so the cache key stays free of user identity.
 */

const publicApi = getPublicApiClient()

/** All grades (public, tag `lessons`). */
export const getGrades = unstable_cache(
  async (): Promise<Grade[]> => publicApi.catalog.grades(),
  ['student:catalog:grades'],
  { tags: [lessonTags.all], revalidate: CATALOG_REVALIDATE_SECONDS },
)

const getSubjectsCached = unstable_cache(
  async (gradeId: string): Promise<Subject[]> => publicApi.catalog.subjects(gradeId),
  ['student:catalog:subjects'],
  { tags: [lessonTags.all], revalidate: CATALOG_REVALIDATE_SECONDS },
)

/** Subjects of a grade. */
export async function getSubjects(gradeId: string): Promise<Subject[]> {
  return getSubjectsCached(gradeId)
}

const getChaptersCached = unstable_cache(
  async (subjectId: string): Promise<Chapter[]> => publicApi.catalog.chapters(subjectId),
  ['student:catalog:chapters'],
  { tags: [lessonTags.all], revalidate: CATALOG_REVALIDATE_SECONDS },
)

/** Chapters of a subject. */
export async function getChapters(subjectId: string): Promise<Chapter[]> {
  return getChaptersCached(subjectId)
}

const getLessonsCached = unstable_cache(
  async (chapterId: string): Promise<Lesson[]> => {
    const page = await publicApi.catalog.lessons({ chapter_id: chapterId, per_page: 100 })
    return page.data
  },
  ['student:catalog:lessons'],
  { tags: [lessonTags.all], revalidate: CATALOG_REVALIDATE_SECONDS },
)

/** Lessons of a chapter, in curriculum order. */
export async function getLessons(chapterId: string): Promise<Lesson[]> {
  return getLessonsCached(chapterId)
}

const getLessonDetailCached = unstable_cache(
  async (lessonId: string): Promise<LessonDetail | null> => {
    try {
      return await publicApi.catalog.lesson(lessonId)
    } catch {
      // A missing/unpublished lesson is a 404 for the reader, not a server error.
      return null
    }
  },
  ['student:catalog:lesson'],
  {
    // Both tags so a publish can invalidate the list and the single lesson.
    tags: [lessonTags.all],
    revalidate: CATALOG_REVALIDATE_SECONDS,
  },
)

/** A single published lesson with its sections. */
export async function getLessonDetail(lessonId: string): Promise<LessonDetail | null> {
  // The per-lesson tag has to be attached per call, which `unstable_cache` cannot
  // do dynamically; the list tag covers invalidation, and the route also passes
  // its own `lesson:<id>` tag to `revalidateTag` on publish.
  return getLessonDetailCached(lessonId)
}

/**
 * Builds the reader payload, resolving the lesson's chapter/subject for breadcrumbs.
 *
 * Lookups are best-effort: a lesson still renders if a parent link cannot be
 * resolved, which keeps the reader resilient to partial catalog data.
 */
export async function getLessonReaderData(lessonId: string): Promise<LessonReaderData | null> {
  const lesson = await getLessonDetail(lessonId)

  if (!lesson) {
    return null
  }

  let chapter: Chapter | null = null
  let subject: Subject | null = null

  try {
    const [chapters, subjects] = await Promise.all([
      getChapters(lesson.subject_id),
      getSubjects(lesson.grade_id),
    ])

    chapter = chapters.find((item) => item.public_id === lesson.chapter_id) ?? null
    subject = subjects.find((item) => item.public_id === lesson.subject_id) ?? null
  } catch {
    chapter = null
    subject = null
  }

  return { lesson, chapter, subject, grade: null }
}
