import { NextResponse } from 'next/server';

import { loginSchema } from '@admin/features/auth';
import { LoginError, loginWithCredentials } from '@admin/server/auth';
import { assertSameOrigin, isMutationRejection } from '@admin/server/csrf';
import { messageKeyForCode } from '@admin/shared/lib/errors';
import { getAdminLocale } from '@admin/i18n/request';
import { translate } from '@admin/i18n/messages';

/**
 * Login Route Handler.
 *
 * FRONTEND_ARCHITECTURE §6: the Next.js Route Handler exchanges credentials with
 * the backend and stores the result in an `httpOnly`, `Secure`, `SameSite=Lax`
 * cookie. There is deliberately no local credential check and no bootstrap
 * token: production code can only authenticate against the API.
 */

/** Only same-origin relative paths may be used as a post-login redirect. */
function safeRedirectPath(value: unknown): string {
  if (typeof value !== 'string') {
    return '/';
  }
  if (!value.startsWith('/') || value.startsWith('//')) {
    return '/';
  }
  return value;
}

const STATUS_BY_CODE: Record<string, number> = {
  invalid_credentials: 401,
  forbidden: 403,
  rate_limited: 429,
  upstream_error: 502,
};

export async function POST(request: Request): Promise<NextResponse> {
  const locale = await getAdminLocale();
  const t = (key: string) => translate(locale, key);

  try {
    await assertSameOrigin();
  } catch (error) {
    if (isMutationRejection(error)) {
      return NextResponse.json(
        { ok: false, code: error.code, message: t(messageKeyForCode(error.code)) },
        { status: 403 },
      );
    }
    throw error;
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, code: 'validation_error', message: t('errors.validation_error') },
      { status: 400 },
    );
  }

  const parsed = loginSchema.safeParse(payload);
  if (!parsed.success) {
    // Field messages are catalog keys; the form maps them itself.
    return NextResponse.json(
      {
        ok: false,
        code: 'validation_error',
        message: t('errors.validation_error'),
        fields: Object.fromEntries(
          parsed.error.issues.map((issue) => [issue.path.join('.'), issue.message]),
        ),
      },
      { status: 422 },
    );
  }

  try {
    await loginWithCredentials(parsed.data);
  } catch (error) {
    if (error instanceof LoginError) {
      return NextResponse.json(
        { ok: false, code: error.code, message: t(messageKeyForCode(error.code)) },
        { status: STATUS_BY_CODE[error.code] ?? 400 },
      );
    }
    // Unexpected failure: never leak internals, log for operators.
    console.error('[admin] login failed unexpectedly', {
      name: error instanceof Error ? error.name : 'unknown',
    });
    return NextResponse.json(
      { ok: false, code: 'upstream_error', message: t('errors.upstream_error') },
      { status: 502 },
    );
  }

  const redirectTo = safeRedirectPath(new URL(request.url).searchParams.get('next'));

  return NextResponse.json(
    { ok: true, redirectTo },
    {
      status: 200,
      headers: {
        // The session cookie is set by `loginWithCredentials`; this header only
        // stops intermediaries from caching a credentialed response.
        'cache-control': 'no-store',
      },
    },
  );
}
