/**
 * Locale routing configuration for the back office.
 *
 * Unlike the student app there is no `[locale]` segment here: staff are a small,
 * known audience and the dashboard URL space stays flat (`/users`, not
 * `/km/users`) so incident links and runbooks do not break when the language
 * changes. `km` remains the default (FRONTEND_ARCHITECTURE §7); the active locale
 * is carried in a cookie read by `i18n/request.ts` on the server and by
 * `<LocaleProvider>` on the client.
 *
 * This module is isomorphic on purpose — the proxy, Server Components and client
 * islands all need the same locale list and cookie name.
 */

/** Locales the back office can render. `km` is the default. */
export const ADMIN_LOCALES = ['km', 'en'] as const;

export type AdminLocale = (typeof ADMIN_LOCALES)[number];

/** Cookie that carries the staff member's language choice. */
export const ADMIN_LOCALE_COOKIE = 'sb_admin_locale';

/** Locale used when the cookie is absent or invalid. */
export const adminDefaultLocale: AdminLocale = 'km';

/** BCP-47 tag per locale, for `Intl` and the `<html lang>` attribute. */
export const ADMIN_LOCALE_TAGS: Readonly<Record<AdminLocale, string>> = {
  km: 'km-KH',
  en: 'en-US',
};

export function isAdminLocale(value: unknown): value is AdminLocale {
  return value === 'km' || value === 'en';
}

/** Narrows untrusted cookie/header input to a supported locale. */
export function resolveAdminLocale(value: string | null | undefined): AdminLocale {
  return isAdminLocale(value) ? value : adminDefaultLocale;
}

/**
 * `<html lang>` for a locale. The document is always left-to-right: Khmer is an
 * LTR script, so `dir` is only asserted for completeness with the student app.
 */
export function adminDirection(_locale: AdminLocale): 'ltr' {
  return 'ltr';
}
