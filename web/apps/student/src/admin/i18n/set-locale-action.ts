'use server';

import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';

import { shouldUseSecureCookies } from '@admin/env';
import { getAdminLocale } from '@admin/i18n/request';
import { ADMIN_LOCALE_COOKIE, isAdminLocale, type AdminLocale } from '@admin/i18n/routing';
import { assertMutationAllowed } from '@admin/server/csrf';
import { requireStaff } from '@admin/server/session';
import { ADMIN_BASE_PATH } from '@admin/shared/constants/routes';
import {
  actionFailure,
  actionSuccess,
  ZodPayloadError,
  type ActionResult,
} from '@admin/shared/lib/errors';

/**
 * Stores the staff member's language choice.
 *
 * The locale lives in a cookie rather than the URL because the back office has
 * no `[locale]` segment (`i18n/routing.ts`), so this action is the only writer of
 * `ADMIN_LOCALE_COOKIE`. It revalidates the admin layout, which is where
 * `getAdminLocale()` is read and handed to `<LocaleProvider>`; without that the
 * server tree would keep rendering the previous language.
 *
 * The cookie is a preference, not a credential: `httpOnly` keeps it server-only
 * (nothing client-side reads it — the locale reaches the browser as a prop) and
 * it outlives the session so a staff member picks a language once.
 */

const LOCALE_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

export interface SetAdminLocaleInput {
  locale: AdminLocale;
  /** Double-submit CSRF token from `readCsrfToken()`. */
  csrfToken?: string;
}

export async function setAdminLocaleAction(
  input: SetAdminLocaleInput,
): Promise<ActionResult<AdminLocale>> {
  const currentLocale = await getAdminLocale();

  try {
    await assertMutationAllowed({ csrfToken: input?.csrfToken });
    await requireStaff();

    const next = input?.locale;
    if (!isAdminLocale(next)) {
      throw new ZodPayloadError(['locale must be a supported admin locale']);
    }

    const cookieStore = await cookies();
    cookieStore.set(ADMIN_LOCALE_COOKIE, next, {
      httpOnly: true,
      secure: shouldUseSecureCookies(),
      sameSite: 'lax',
      path: '/',
      maxAge: LOCALE_COOKIE_MAX_AGE_SECONDS,
    });

    revalidatePath(ADMIN_BASE_PATH, 'layout');

    return actionSuccess(next);
  } catch (error) {
    return actionFailure(error, currentLocale);
  }
}
