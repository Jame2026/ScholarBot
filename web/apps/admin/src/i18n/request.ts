import 'server-only';

import { cookies } from 'next/headers';

import {
  ADMIN_LOCALE_COOKIE,
  adminDefaultLocale,
  resolveAdminLocale,
  type AdminLocale,
} from './routing';
import { createTranslator, type Translate } from './messages';

/**
 * Server-side i18n request context.
 *
 * There is no `next-intl` middleware in the back office (the app has no
 * `[locale]` segment), so this module is the equivalent of next-intl's
 * `getRequestConfig`: it resolves the active locale once per request and hands
 * back a translator. Server Components, Server Actions and Route Handlers all
 * call through here, which is why the locale is read from a cookie rather than
 * from the URL.
 */

/** Reads the locale cookie. Falls back to `km` when absent or unsupported. */
export async function getAdminLocale(): Promise<AdminLocale> {
  const cookieStore = await cookies();
  return resolveAdminLocale(cookieStore.get(ADMIN_LOCALE_COOKIE)?.value);
}

/** Translator for Server Components, actions and route handlers. */
export async function getTranslator(): Promise<Translate> {
  return createTranslator(await getAdminLocale());
}

export { ADMIN_LOCALE_COOKIE, adminDefaultLocale, type AdminLocale };
