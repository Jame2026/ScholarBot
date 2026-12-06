import type { Metadata } from 'next';

import { LoginForm } from '@/features/auth';
import { getAdminLocale } from '@/i18n/request';
import { translate } from '@/i18n/messages';

export const metadata: Metadata = {
  title: 'Sign in',
};

/**
 * Login page (Server Component).
 *
 * The proxy redirects signed-in staff away from here, so this page can assume an
 * anonymous visitor. `next` is validated as a same-origin relative path both here
 * and in the login Route Handler (open-redirect defence).
 */
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const locale = await getAdminLocale();
  const t = (key: string) => translate(locale, key);

  const rawNext = params.next;
  const candidate = Array.isArray(rawNext) ? rawNext[0] : rawNext;
  const next =
    candidate && candidate.startsWith('/') && !candidate.startsWith('//') ? candidate : '/';
  const expired = (Array.isArray(params.expired) ? params.expired[0] : params.expired) === '1';

  return (
    <main className="grid min-h-dvh place-items-center bg-surface px-4 py-12">
      <div className="flex w-full max-w-sm flex-col items-center gap-6">
        <div className="text-center">
          <p className="text-sm font-semibold text-brand-700">{t('common.appName')}</p>
          <p className="text-xs text-foreground-muted">{t('common.backOffice')}</p>
        </div>

        {expired ? (
          <p
            role="status"
            className="w-full rounded-md border border-warning-500/30 bg-warning-container p-3 text-sm text-warning-600"
          >
            {t('auth.sessionExpiredNotice')}
          </p>
        ) : null}

        <LoginForm next={next} />
      </div>
    </main>
  );
}
