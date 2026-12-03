import 'server-only'

import type { Chapter, Grade, Lesson, LessonDetail, Subject } from '@scholarbot/api-client'

import {
  getServerApiClient,
  lessonCache,
  lessonsCache,
} from '@/lib/api-server'

import type { LessonReaderData } from '../types'
import { lessonTags } from './keys'

/**
 * Server-side lesson catalog reads.
 *
 * Everything here is public catalog content, so it uses the tagged cache policy:
 * `lessons` for lists, `lesson:<id>` for a single lesson. Mutations that publish
 * content call `revalidateTag` with the same names.
 */

/** All grades (public, cacheable). */
export async function getGrades(): Promise<Grade[]> {
  const api = getServerApiClient(lessonsCache([lessonTags.all]))
  return api.catalog.grades()
}

/** Subjects of a grade. */
export async function getSubjects(gradeId: string): Promise<Subject[]> {
  const api = getServerApiClient(lessonsCache([lessonTags.all]))
  return api.catalog.subjects(gradeId)
}

/** Chapters of a subject. */
export async function getChapters(subjectId: string): Promise<Chapter[]> {
  const api = getServerApiClient(lessonsCache([lessonTags.all]))
  return api.catalog.chapters(subjectId)
}

/** Lessons of a chapter, in curriculum order. */
export async function getLessons(chapterId: string): Promise<Lesson[]> {
  const api = getServerApiClient(lessonsCache([lessonTags.all]))
  const page = await api.catalog.lessons({ chapter_id: chapterId, per_page: 100 })
  return page.data
}

/** A single published lesson with its sections and the student's progress. */
export async function getLessonDetail(lessonId: string): Promise<LessonDetail | null> {
  const api = getServerApiClient(lessonCache(lessonId))

  try {
    return await api.catalog.lesson(lessonId)
  } catch {
    // A missing/unpublished lesson is a 404 for the reader, not a server error.
    return null
  }
}

/**
 * Builds the reader payload, resolving the lesson's chapter/subject/grade for
 * breadcrumbs. Lookups are best-effort: a lesson still renders if a parent link
 * cannot be resolved.
 */
export async function getLessonReaderData(lessonId: string): Promise<LessonReaderData | null> {
  const lesson = await getLessonDetail(lessonId)

  if (!lesson) {
    return null
  }

  let chapter: Chapter | null = null
  let subject: Subject | null = null
  let grade: Grade | null = null

  try {
    const chaptersAndSubjects = await Promise.all([
      getChapters(lesson.subject_id),
      getSubjects(lesson.grade_id),
    ])
    const chapters = chaptersAndSubjects[0]
    const subjects = chaptersAndSubjects[1]

    chapter = chapters.find((item) => item.public_id === lesson.chapter_id) ?? null
    subject = subjects.find((item) => item.public_id === lesson.subject_id) ?? null
  } catch {
    chapter = null
    subject = null
  }

  return { lesson, chapter, subject, grade }
}
