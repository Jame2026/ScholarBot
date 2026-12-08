'use client';

import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import Link from 'next/link';

import { useLocale } from '@admin/i18n/locale-provider';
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

/** Router with the same API as Next.js, re-exported so features have one seam. */
export function useAdminNavigation() {
  const router = useRouter();
  return {
    push: (href: string) => router.push(href),
    replace: (href: string) => router.replace(href),
    refresh: () => router.refresh(),
    back: () => router.back(),
  };
}

/** Current pathname, without the (absent) locale segment. */
export function useAdminPathname(): string {
  return usePathname() ?? '/';
}

/** Read-only view of the current `searchParams` as a plain object. */
export function useAdminSearchParams(): URLSearchParams {
  return new URLSearchParams(useSearchParams()?.toString() ?? '');
}

/** The locale currently rendered in the client tree. */
export function useAdminLocale(): AdminLocale {
  return useLocale();
}
