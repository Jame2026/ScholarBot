import type { Locale } from '@scholarbot/i18n'

import { parseStartAppParam, type StartAppTarget } from '@/lib/telegram'

import { startAppHref } from '../types'

/**
 * Resolves a Telegram `startapp` deep link into an app route.
 *
 * Used by the Mini App entry screen: a bot button opening `startapp=lesson_123`
 * lands directly on that lesson, while an unknown payload falls through to the
 * Mini App home instead of erroring.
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
