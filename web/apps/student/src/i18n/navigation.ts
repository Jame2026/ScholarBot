import { createNavigation } from 'next-intl/navigation'

import { routing } from './routing'

/**
 * Locale-aware navigation primitives for next-intl.
 *
 * `link` is used by chrome that only knows a *relative* path (`/pricing`) and lets
 * next-intl add the locale prefix. Route code and features that already build an
 * explicit `/${locale}/...` href keep using `shared/components/app-link`, because those
 * hrefs are also used as plain strings (form redirects, Telegram deep links) and
 * re-prefixing them here would produce `/km/km/lessons`.
 */
export const { Link, redirect, usePathname, useRouter, getPathname } = createNavigation(routing)
