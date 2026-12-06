/**
 * Catalog query hooks: grades → subjects → chapters → lessons.
 *
 * Lesson content is cacheable, so these hooks use a long client `staleTime`:
 * the catalog changes on an editorial cadence, not per request.
 */

'use client'

import { useQuery } from '@tanstack/react-query'

import type { Id } from '../core/wire'
import type { ListLessonsInput } from '../endpoints/lessons'
import { queryKeys } from '../query-keys'
import { useApiClient } from './api-client-provider'

/** Catalog data changes rarely; five minutes keeps navigation instant offline-ish. */
const CATALOG_STALE_MS = 5 * 60 * 1000

/** Every grade, in curriculum order. */
export function useGrades() {
  const api = useApiClient()

  return useQuery({
    queryKey: queryKeys.lessons.grades(),
    queryFn: () => api.catalog.grades(),
    staleTime: CATALOG_STALE_MS,
  })
}

/** Every subject. */
export function useSubjects() {
  const api = useApiClient()

  return useQuery({
    queryKey: queryKeys.lessons.subjects(),
    queryFn: () => api.catalog.subjects(),
    staleTime: CATALOG_STALE_MS,
  })
}

/** Chapters of one grade and subject. Disabled until both are chosen. */
export function useChapters(gradeId: Id | undefined, subjectId: Id | undefined) {
  const api = useApiClient()

  return useQuery({
    queryKey: queryKeys.lessons.chapters(gradeId ?? '', subjectId ?? ''),
    queryFn: () => api.catalog.chapters(gradeId as Id, subjectId as Id),
    enabled: Boolean(gradeId && subjectId),
    staleTime: CATALOG_STALE_MS,
  })
}

/** Paginated lesson list for one filter combination. */
export function useLessons(input: ListLessonsInput = {}) {
  const api = useApiClient()

  return useQuery({
    queryKey: queryKeys.lessons.list(input),
    queryFn: () => api.catalog.lessons(input),
    staleTime: CATALOG_STALE_MS,
  })
}

/** One lesson with its structured sections. */
export function useLesson(lessonId: Id | undefined) {
  const api = useApiClient()

  return useQuery({
    queryKey: queryKeys.lessons.detail(lessonId ?? ''),
    queryFn: () => api.catalog.lesson(lessonId as Id),
    enabled: Boolean(lessonId),
    staleTime: CATALOG_STALE_MS,
  })
}
