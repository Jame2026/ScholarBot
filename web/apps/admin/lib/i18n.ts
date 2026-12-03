import 'server-only';

import { cookies } from 'next/headers';

import {
  adminDefaultLocale,
  createTranslator,
  isAdminLocale,
  type AdminLocale,
  type Translate,
} from '@/lib/messages';

/** Locale cookie for the back office (staff can switch km/en; km is default). */
export const ADMIN_LOCALE_COOKIE = 'sb_admin_locale';

export function resolveAdminLocale(value: string | undefined | null): AdminLocale {
  return isAdminLocale(value) ? value : adminDefaultLocale;
}

export async function getAdminLocale(): Promise<AdminLocale> {
  const cookieStore = await cookies();
  return resolveAdminLocale(cookieStore.get(ADMIN_LOCALE_COOKIE)?.value);
}

/** Server-side translator for Server Components, actions and route handlers. */
export async function getTranslator(): Promise<Translate> {
  return createTranslator(await getAdminLocale());
}
