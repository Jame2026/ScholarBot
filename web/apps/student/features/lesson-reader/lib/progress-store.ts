'use client'

import { clampProgress, type ReadingProgress } from '../types'

/**
 * Reading progress store.
 *
 * Progress is a per-lesson client value persisted in localStorage (explicitly
 * allowed by FRONTEND_ARCHITECTURE.md §9.1). It is modelled as an external store
 * so components can subscribe via `useSyncExternalStore` instead of copying
 * storage into React state from an effect: the snapshot is cached, so repeated
 * reads are referentially stable.
 */

const STORAGE_PREFIX = 'scholarbot:reading-progress:'

const DEFAULT_PROGRESS: ReadingProgress = { completed: false, scrollPosition: 0 }

type Listener = () => void

const listeners = new Set<Listener>()
const snapshots = new Map<string, ReadingProgress>()

function storageKey(lessonId: string): string {
  return `${STORAGE_PREFIX}${lessonId}`
}

function readStored(lessonId: string): ReadingProgress | null {
  try {
    const raw = window.localStorage.getItem(storageKey(lessonId))

    if (!raw) {
      return null
    }

    const parsed = JSON.parse(raw) as Partial<ReadingProgress> | null

    if (typeof parsed?.completed === 'boolean' && typeof parsed.scrollPosition === 'number') {
      return {
        completed: parsed.completed,
        scrollPosition: clampProgress(parsed.scrollPosition),
      }
    }

    return null
  } catch {
    // Corrupted value or blocked storage: start from the default.
    return null
  }
}

function emit(): void {
  for (const listener of listeners) {
    listener()
  }
}

/** Registers a change listener (called by `useSyncExternalStore`). */
export function subscribeReadingProgress(listener: Listener): () => void {
  listeners.add(listener)

  return () => {
    listeners.delete(listener)
  }
}

/** Current progress for a lesson; the same object is returned until it changes. */
export function getReadingProgressSnapshot(lessonId: string): ReadingProgress {
  const cached = snapshots.get(lessonId)

  if (cached) {
    return cached
  }

  const stored = readStored(lessonId) ?? DEFAULT_PROGRESS
  snapshots.set(lessonId, stored)
  return stored
}

/** Server/hydration snapshot: always "not started" so markup matches. */
export function getReadingProgressServerSnapshot(): ReadingProgress {
  return DEFAULT_PROGRESS
}

/** Persists and publishes progress for a lesson. */
export function setReadingProgress(lessonId: string, next: ReadingProgress): void {
  const normalized: ReadingProgress = {
    completed: next.completed,
    scrollPosition: clampProgress(next.scrollPosition),
  }

  const current = snapshots.get(lessonId)

  if (
    current &&
    current.completed === normalized.completed &&
    current.scrollPosition === normalized.scrollPosition
  ) {
    return
  }

  snapshots.set(lessonId, normalized)

  try {
    window.localStorage.setItem(storageKey(lessonId), JSON.stringify(normalized))
  } catch {
    // Progress is a convenience; a storage failure must never block reading.
  }

  emit()
}
