import 'server-only'

import { cookies } from 'next/headers'

import type { Locale } from '@scholarbot/i18n'

/**
 * Language preference persistence.
 *
 * next-intl's negotiation reads the `NEXT_LOCALE` cookie on the next visit, so the choice
 * survives even though every URL carries an explicit locale prefix. The cookie write
 * lives in `server/` because app code is only allowed to touch cookies here
 * (FRONTEND_ARCHITECTURE.md §4).
 */

const LOCALE_COOKIE = 'NEXT_LOCALE'

/** One year: a language choice is not a session-scoped preference. */
const LOCALE_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365

/** Stores the validated locale for future locale negotiation. */
export async function setLocalePreference(locale: Locale): Promise<void> {
  const store = await cookies()

  store.set({
    name: LOCALE_COOKIE,
    value: locale,
    path: '/',
    sameSite: 'lax',
    maxAge: LOCALE_COOKIE_MAX_AGE_SECONDS,
  })
}
