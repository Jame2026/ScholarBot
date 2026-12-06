/**
 * Public catalog: grades, subjects, chapters, and published lessons.
 */
import type { ApiTransport } from '../core/fetcher'
import type { Id, Paginated } from '../core/wire'

export interface Grade {
  id: Id
  code: string
  name_km: string
  name_en: string
}

export interface Subject {
  id: Id
  code: string
  name_km: string
  name_en: string
}

export interface Chapter {
  id: Id
  number: number
  title_km: string
  title_en: string | null
}

export type LessonStatus = 'draft' | 'published'

export interface Lesson {
  id: Id
  chapter_id: Id
  number: number
  title_km: string
  summary_km: string | null
  status: LessonStatus
}

export type LessonSectionKind = 'text' | 'example' | 'exercise' | 'summary'

export interface LessonSection {
  id: Id
  type: LessonSectionKind
  heading_km: string | null
  body_km: string
  sort_order: number
}

export interface LessonDetail extends Lesson {
  sections: LessonSection[]
}

export interface ListLessonsInput {
  chapter_id?: Id
  subject_id?: Id
  grade_id?: Id
  q?: string
  page?: number
  per_page?: number
}

export interface LessonsEndpoints {
  grades: () => Promise<Grade[]>
  subjects: () => Promise<Subject[]>
  /** Chapters of one grade's curriculum for a subject. */
  chapters: (gradeId: Id, subjectId: Id) => Promise<Chapter[]>
  lessons: (input?: ListLessonsInput) => Promise<Paginated<Lesson>>
  lesson: (id: Id) => Promise<LessonDetail>
}

export function createLessonsEndpoints(http: ApiTransport): LessonsEndpoints {
  return {
    grades: () => http.get<Grade[]>('/grades'),
    subjects: () => http.get<Subject[]>('/subjects'),
    chapters: (gradeId, subjectId) =>
      http.get<Chapter[]>('/chapters', { query: { grade_id: gradeId, subject_id: subjectId } }),
    lessons: (input = {}) => http.getList<Lesson>('/lessons', { query: { ...input } }),
    lesson: (id) => http.get<LessonDetail>(`/lessons/${encodeURIComponent(id)}`),
  }
}
