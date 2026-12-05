'use client'

import { useCallback, useEffect, useSyncExternalStore } from 'react'

import type { ReadingProgress } from '../types'
import {
  getReadingProgressServerSnapshot,
  getReadingProgressSnapshot,
  setReadingProgress,
  subscribeReadingProgress,
} from '../lib/progress-store'

interface UseReadingProgressValue {
  readonly progress: ReadingProgress
  readonly markComplete: () => void
}

/** How far down the page counts as finished. */
const COMPLETE_RATIO = 0.95

/**
 * Reading progress for one lesson.
 *
 * The value comes from an external store backed by localStorage, so render stays pure
 * and hydration starts from "not started". The effect only subscribes to a real
 * external system (the scroll position) and writes back into the store, throttled with
 * `requestAnimationFrame` to keep scrolling smooth on low-end Android devices.
 */
export function useReadingProgress(
  lessonId: string,
  sectionCount: number,
): UseReadingProgressValue {
  const progress = useSyncExternalStore(
    subscribeReadingProgress,
    () => getReadingProgressSnapshot(lessonId),
    getReadingProgressServerSnapshot,
  )

  useEffect(() => {
    let frame: number | null = null

    const onScroll = () => {
      if (frame !== null) {
        return
      }

      frame = window.requestAnimationFrame(() => {
        frame = null

        const scrollable = document.documentElement.scrollHeight - window.innerHeight
        const ratio = scrollable <= 0 ? 1 : window.scrollY / scrollable

        setReadingProgress(lessonId, {
          scrollPosition: ratio,
          // Finished when the student reached the end of a non-trivial lesson.
          completed: sectionCount > 0 && ratio >= COMPLETE_RATIO,
        })
      })
    }

    window.addEventListener('scroll', onScroll, { passive: true })
    onScroll()

    return () => {
      window.removeEventListener('scroll', onScroll)

      if (frame !== null) {
        window.cancelAnimationFrame(frame)
      }
    }
  }, [lessonId, sectionCount])

  const markComplete = useCallback(() => {
    setReadingProgress(lessonId, { completed: true, scrollPosition: 1 })
  }, [lessonId])

  return { progress, markComplete }
}
