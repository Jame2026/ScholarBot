import { NextResponse } from 'next/server';

import { assertMutationAllowed, isMutationRejection } from '@/lib/csrf';
import { messageKeyForCode } from '@/lib/errors';
import { getAdminLocale } from '@/lib/i18n';
import { translate } from '@/lib/messages';
import { getSession } from '@/lib/session';
import { logoutSession } from '@/lib/auth';

/**
 * Logout Route Handler.
 *
 * Clears the httpOnly session and the CSRF cookie. The origin + CSRF checks run
 * before anything else, so a third-party page cannot sign a staff member out.
 */
export async function POST(request: Request): Promise<NextResponse> {
  const locale = await getAdminLocale();
  const t = (key: string) => translate(locale, key);

  const submittedToken = request.headers.get('x-csrf-token') ?? undefined;
  try {
    await assertMutationAllowed({ csrfToken: submittedToken });
  } catch (error) {
    if (isMutationRejection(error)) {
      return NextResponse.json(
        { ok: false, code: error.code, message: t(messageKeyForCode(error.code)) },
        { status: 403 },
      );
    }
    throw error;
  }

  const session = await getSession();
  await logoutSession(session?.token ?? null);

  return NextResponse.json(
    { ok: true },
    { status: 200, headers: { 'cache-control': 'no-store' } },
  );
}
