/**
 * Admin: lesson review (draft → review → published).
 *
 * Reviewers see drafts that published endpoints hide, so the admin lesson list
 * and detail reuse the public {@link Lesson} / {@link LessonDetail} shapes.
 */

import type { ApiTransport } from '../../core/fetcher'
import type { Id, Paginated } from '../../core/wire'
import type { Lesson, LessonDetail } from '../lessons'
import { adminQuery, type AdminListParams, type AdminReasonInput } from './params'

/** Lesson review input (approve or reject a draft). */
export interface AdminLessonReviewInput {
  action: 'approve' | 'reject'
  notes?: string
}

/** Admin lesson review namespace. */
export interface AdminLessonsEndpoints {
  list: (params?: AdminListParams) => Promise<Paginated<Lesson>>
  /** Full lesson incl. sections, for the review screen (drafts included). */
  get: (id: Id) => Promise<LessonDetail>
  review: (id: Id, input: AdminLessonReviewInput) => Promise<Lesson>
  publish: (id: Id, input?: AdminReasonInput) => Promise<Lesson>
}

/** Build the admin lesson review endpoints on top of the shared transport. */
export function createAdminLessonsEndpoints(http: ApiTransport): AdminLessonsEndpoints {
  return {
    list: (params) => http.getList<Lesson>('/admin/lessons', { query: adminQuery(params) }),
    get: (id) => http.get<LessonDetail>(`/admin/lessons/${encodeURIComponent(id)}`),
    review: (id, input) =>
      http.post<Lesson>(`/admin/lessons/${encodeURIComponent(id)}/review`, input),
    publish: (id, input) =>
      http.post<Lesson>(`/admin/lessons/${encodeURIComponent(id)}/publish`, input ?? {}),
  }
}
