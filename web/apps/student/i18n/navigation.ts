import { createNavigation } from 'next-intl/navigation'

import { routing } from './routing'

/**
 * Locale-aware navigation primitives.
 *
 * Feature code imports `Link`/`useRouter`/`redirect` from here instead of
 * `next/link` and `next/navigation`, so a route can never be linked without its
 * locale prefix.
 */
export const { Link, redirect, usePathname, useRouter, getPathname } = createNavigation(routing)
