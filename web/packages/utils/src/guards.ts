/**
 * Small type-level and async guards used across packages and apps.
 */

/** Narrow away `null` and `undefined`; `0`, `''`, and `false` are values. */
export function isPresent<T>(value: T | null | undefined): value is T {
  return value !== null && value !== undefined
}

/**
 * Throw when a runtime condition cannot hold.
 *
 * Use at the boundary where data enters typed code (API responses, env vars),
 * not for user input validation — that belongs in Zod schemas.
 */
export function invariant(condition: unknown, message = 'Invariant violation'): asserts condition {
  if (!condition) throw new Error(message)
}

/**
 * Exhaustiveness check for discriminated unions.
 *
 * Calling it in the `default` branch turns a forgotten case into a compile
 * error instead of a silent fallthrough.
 */
export function assertNever(value: never, message = 'Unexpected value'): never {
  throw new Error(`${message}: ${String(value)}`)
}

/** Resolve after `ms` milliseconds. */
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}
