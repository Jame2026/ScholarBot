/**
 * Route bases that other modules need to reason about without importing the app tree.
 *
 * Kept in `shared/constants` because the proxy's matcher, the CSP `frame-ancestors`
 * exception and the Mini App layout all have to agree on the same path — a drift here
 * would either break Telegram embedding or bounce Mini App screens through the auth
 * guard.
 */

/** Locale-relative prefix of the Telegram Mini App entry (`/[locale]/tg`). */
export const MINIAPP_BASE_PATH = '/tg'

/** Public marketing routes, used by `sitemap.ts` for both locales. */
export const MARKETING_PATHS: readonly string[] = ['', '/pricing', '/legal/terms', '/legal/privacy']
