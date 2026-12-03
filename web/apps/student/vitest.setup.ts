import '@testing-library/jest-dom/vitest'

/**
 * Vitest setup for the student app.
 *
 * - `jest-dom` matchers for behavior-oriented DOM assertions.
 * - jsdom lacks a few Web APIs the reader and chat hooks touch; the minimal
 *   stubs below keep unit tests free of defensive `if (typeof ...)` code in
 *   production modules.
 */
if (typeof window !== 'undefined') {
  if (!('matchMedia' in window)) {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: (query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        addListener: () => undefined,
        removeListener: () => undefined,
        dispatchEvent: () => false,
      }),
    })
  }

  if (!('scrollTo' in window)) {
    Object.defineProperty(window, 'scrollTo', {
      writable: true,
      value: () => undefined,
    })
  }
}
