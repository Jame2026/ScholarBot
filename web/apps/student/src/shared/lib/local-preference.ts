'use client'

/**
 * Tiny external store for client display preferences.
 *
 * Reading `localStorage` during render is not allowed (it differs between server
 * and client), and copying it into state from an effect causes cascading renders
 * that React 19's lint rules reject. An external store read through
 * `useSyncExternalStore` is the supported pattern: the server snapshot is the
 * default, the client snapshot is the stored value, and hydration reconciles
 * without an extra render.
 */

const STORAGE_KEY = 'scholarbot:reader-large-text'

type Listener = () => void

const listeners = new Set<Listener>()

/** `undefined` means "not read yet"; `null` is never used as a value. */
let cached: boolean | undefined

function emit(): void {
  for (const listener of listeners) {
    listener()
  }
}

/** Registers a change listener (called by `useSyncExternalStore`). */
export function subscribeLargeText(listener: Listener): () => void {
  listeners.add(listener)

  return () => {
    listeners.delete(listener)
  }
}

/** Current preference; reads storage once and caches the result. */
export function getLargeTextSnapshot(): boolean {
  if (cached !== undefined) {
    return cached
  }

  try {
    cached = window.localStorage.getItem(STORAGE_KEY) === '1'
  } catch {
    // Private mode / blocked storage: treat as the default.
    cached = false
  }

  return cached
}

/** Server/hydration snapshot — always the default, so markup matches. */
export function getLargeTextServerSnapshot(): boolean {
  return false
}

/** Persists and publishes a new preference. */
export function setLargeTextPreference(next: boolean): void {
  cached = next

  try {
    window.localStorage.setItem(STORAGE_KEY, next ? '1' : '0')
  } catch {
    // The preference still applies for this document.
  }

  emit()
}
