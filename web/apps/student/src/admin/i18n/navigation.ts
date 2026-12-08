'use client';

import Link from 'next/link';

import type { AdminLocale } from '@admin/i18n/routing';

/**
 * Locale-aware navigation primitives.
 *
 * The back office has no `[locale]` URL segment, so "locale-aware" here means the
 * opposite of the usual next-intl setup: links must *not* gain a prefix, and the
 * active locale must survive a client navigation. Keeping the three navigation
 * imports behind this module gives features one seam to change if the admin app
 * ever adopts locale-prefixed routes, and stops feature components from reaching
 * into `next/navigation` directly.
 *
 * Route strings themselves live in `shared/constants/routes.ts`.
 */

export { Link };
export type { AdminLocale };
