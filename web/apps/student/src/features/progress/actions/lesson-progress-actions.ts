'use server'

import { revalidatePath } from 'next/cache'

import { getUserApiClient } from '@/server/api'

export interface LessonProgressResult {
  readonly ok: boolean
  readonly completedAt: string | null
}

const lessonIdPattern = /^\d{1,18}$/

/** Records that the student opened a lesson (feeds "continue reading"). */
export async function openLessonAction(lessonId: string): Promise<void> {
  if (!lessonIdPattern.test(lessonId)) return
  try {
    await getUserApiClient().me.openLesson(lessonId)
  } catch {
    // Progress is best-effort; reading must never fail because of it.
  }
}

/** Marks a lesson done; idempotent on the backend. */
export async function completeLessonAction(lessonId: string): Promise<LessonProgressResult> {
  if (!lessonIdPattern.test(lessonId)) return { ok: false, completedAt: null }
  try {
    const progress = await getUserApiClient().me.completeLesson(lessonId)
    revalidatePath('/[locale]/(app)', 'layout')
    return { ok: true, completedAt: progress.completed_at }
  } catch {
    return { ok: false, completedAt: null }
  }
}
