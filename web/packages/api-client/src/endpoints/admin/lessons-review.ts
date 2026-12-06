/**
 * Admin: lesson review. Staff see drafts that the student catalog hides.
 */

import type { ApiTransport } from '../../core/fetcher'
import type { Id, Paginated } from '../../core/wire'
import { adminQuery, type AdminListParams } from './params'

export type AdminLessonStatus = 'draft' | 'published'

export interface AdminLesson {
  id: Id
  chapter_id: Id
  number: number
  title_km: string
  summary_km: string | null
  status: AdminLessonStatus
}

export type AdminLessonSectionType = 'text' | 'example' | 'exercise' | 'summary'

export interface AdminLessonSection {
  id: Id
  type: AdminLessonSectionType
  heading_km: string | null
  body_km: string
  sort_order: number
}

export interface AdminLessonDetail extends AdminLesson {
  sections: AdminLessonSection[]
}

/** Publish (`true`) or move back to draft (`false`); the reason is audited. */
export interface AdminLessonReviewInput {
  publish: boolean
  reason: string
}

export interface AdminLessonsEndpoints {
  list: (params?: AdminListParams) => Promise<Paginated<AdminLesson>>
  get: (id: Id) => Promise<AdminLessonDetail>
  review: (id: Id, input: AdminLessonReviewInput) => Promise<void>
}

export function createAdminLessonsEndpoints(http: ApiTransport): AdminLessonsEndpoints {
  return {
    list: (params) => http.getList<AdminLesson>('/lessons', { query: adminQuery(params) }),
    get: (id) => http.get<AdminLessonDetail>(`/lessons/${encodeURIComponent(id)}`),
    review: (id, input) => http.post<void>(`/lessons/${encodeURIComponent(id)}/review`, input),
  }
}
