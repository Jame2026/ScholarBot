/**
 * Public entrypoint for @scholarbot/config.
 *
 * Apps and packages import shared tooling configuration from here instead of
 * duplicating it. Nothing in this package runs at request time.
 */
export { createPostcssConfig } from './postcss'
export { libraryRules, libraryIgnores } from './eslint'

/** Supported locales in priority order; Khmer is the product default. */
export const locales = ['km', 'en'] as const

/** Default locale used when none is negotiated. */
export const defaultLocale = 'km'

/** Display timezone for all presented timestamps. */
export const displayTimeZone = 'Asia/Phnom_Penh'

/**
 * Client JavaScript budget for a student route in bytes (gzipped), enforced by
 * the bundle-size check described in FRONTEND_ARCHITECTURE.md §11.
 */
export const studentClientJsBudgetBytes = 150 * 1024
