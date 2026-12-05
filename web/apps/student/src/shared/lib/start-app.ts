/**
 * Telegram Mini App deep links.
 *
 * `startapp` is the bridge between bot buttons and Mini App screens, so the whole
 * grammar lives in one pure module: the bot and the app cannot drift, and the
 * parser is unit tested without a WebView.
 *
 * Supported grammar (kept intentionally boring): `lesson_<id>`, `plan_<id>`,
 * `checkout_<orderId>`.
 */

import type { Locale } from '@scholarbot/i18n'

/** Deep-link targets encoded in `startapp`. */
export type StartAppTarget =
  | { readonly kind: 'lesson'; readonly id: string }
  | { readonly kind: 'plan'; readonly id: string }
  | { readonly kind: 'checkout'; readonly id: string }

const START_APP_PREFIXES: readonly { prefix: string; kind: StartAppTarget['kind'] }[] = [
  { prefix: 'lesson_', kind: 'lesson' },
  { prefix: 'plan_', kind: 'plan' },
  { prefix: 'checkout_', kind: 'checkout' },
]

/**
 * Parses a `startapp` payload into a route target.
 *
 * Returns `null` for empty/unknown input rather than guessing, so a malformed
 * deep link lands on the Mini App home screen.
 */
export function parseStartAppParam(raw: string | null | undefined): StartAppTarget | null {
  if (!raw) {
    return null
  }

  const value = raw.trim()

  for (const { prefix, kind } of START_APP_PREFIXES) {
    if (value.startsWith(prefix)) {
      const id = value.slice(prefix.length).trim()

      if (id.length === 0) {
        return null
      }

      return { kind, id }
    }
  }

  return null
}

/** Resolves a `startapp` target into a locale-prefixed app path. */
export function startAppHref(target: StartAppTarget, locale: Locale): string {
  switch (target.kind) {
    case 'lesson':
      // The canonical reader URL also carries subject and chapter, which a deep link
      // does not; the lessons browser resolves the id and redirects once.
      return `/${locale}/lessons?lesson=${encodeURIComponent(target.id)}`
    case 'plan':
      return `/${locale}/subscription#plan-${target.id}`
    case 'checkout':
      return `/${locale}/checkout/${target.id}`
    default:
      return `/${locale}`
  }
}

/**
 * Resolves a Telegram `startapp` deep link into an app route.
 *
 * A bot button opening `startapp=lesson_123` lands directly on that lesson, while
 * an unknown payload falls through to the Mini App home instead of erroring.
 */
export function resolveStartAppRoute(
  rawStartParam: string | null | undefined,
  locale: Locale,
): { readonly target: StartAppTarget | null; readonly href: string } {
  const target = parseStartAppParam(rawStartParam)

  if (!target) {
    return { target: null, href: `/${locale}` }
  }

  return { target, href: startAppHref(target, locale) }
}
