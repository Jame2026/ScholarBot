/**
 * Catalog: grades, subjects, chapters, lessons.
 *
 * Lesson bodies are structured sections (never raw HTML) so the reader can
 * render Khmer typography safely (FRONTEND_ARCHITECTURE.md §7, §9.1).
 */

import type { ApiTransport } from '../core/fetcher'
import type { Id, IsoDateTime, Paginated } from '../core/wire'

/** A school grade (e.g. grade 12). */
export interface Grade {
  public_id: Id
  code: string
  name_km: string
  name_en: string
  sort_order: number
}

/** A subject within a grade. */
export interface Subject {
  public_id: Id
  grade_id: Id
  code: string
  name_km: string
  name_en: string
  icon: string | null
  sort_order: number
}

/** A curriculum a grade follows. */
export interface Curriculum {
  public_id: Id
  code: string
  name_km: string
  name_en: string
}

/** A chapter inside a subject. */
export interface Chapter {
  public_id: Id
  subject_id: Id
  title_km: string
  title_en: string
  sort_order: number
  lesson_count: number
}

/** Lesson lifecycle: draft -> review -> published. */
export type LessonStatus = 'draft' | 'review' | 'published'

/** A lesson in a list. */
export interface Lesson {
  public_id: Id
  chapter_id: Id
  subject_id: Id
  grade_id: Id
  title_km: string
  title_en: string
  status: LessonStatus
  estimated_minutes: number
  sort_order: number
  published_at: IsoDateTime | null
}

/** Structured lesson content kinds (never raw HTML). */
export type LessonSectionKind = 'text' | 'example' | 'exercise' | 'summary'

/** One structured section of a lesson. */
export interface LessonSection {
  public_id: Id
  kind: LessonSectionKind
  title_km: string | null
  title_en: string | null
  body_md: string
  sort_order: number
}

/** `GET /catalog/lessons/{id}` — a lesson with its sections and progress. */
export interface LessonDetail extends Lesson {
  sections: LessonSection[]
  progress: { completed: boolean; scroll_position: number } | null
}

/** Input for listing lessons. */
export interface ListLessonsInput {
  chapter_id?: Id
  subject_id?: Id
  grade_id?: Id
  page?: number
  per_page?: number
}

/** Catalog namespace of the API client. */
export interface LessonsEndpoints {
  /** Every grade, in curriculum order. */
  grades: () => Promise<Grade[]>
  /** Subjects for a grade (all subjects when omitted). */
  subjects: (gradeId?: Id) => Promise<Subject[]>
  /** Chapters of a subject. */
  chapters: (subjectId: Id) => Promise<Chapter[]>
  /** Paginated lesson list, filterable by chapter/subject/grade. */
  lessons: (input?: ListLessonsInput) => Promise<Paginated<Lesson>>
  /** One lesson with its structured sections. */
  lesson: (id: Id) => Promise<LessonDetail>
}

/** Build the catalog endpoints on top of the shared transport. */
export function createLessonsEndpoints(http: ApiTransport): LessonsEndpoints {
  return {
    grades: () => http.get<Grade[]>('/catalog/grades'),
    subjects: (gradeId) =>
      http.get<Subject[]>('/catalog/subjects', { query: { grade_id: gradeId } }),
    chapters: (subjectId) =>
      http.get<Chapter[]>('/catalog/chapters', { query: { subject_id: subjectId } }),
    lessons: (input = {}) =>
      http.getList<Lesson>('/catalog/lessons', {
        query: {
          chapter_id: input.chapter_id,
          subject_id: input.subject_id,
          grade_id: input.grade_id,
          page: input.page,
          per_page: input.per_page,
        },
      }),
    lesson: (id) => http.get<LessonDetail>(`/catalog/lessons/${encodeURIComponent(id)}`),
  }
}
