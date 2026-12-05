import Link from 'next/link';

import { getAdminLocale } from '@/i18n/request';
import { translate } from '@/i18n/messages';

/** 404 for unknown back-office routes. */
export default async function NotFound() {
  const locale = await getAdminLocale();
  const t = (key: string) => translate(locale, key);

  return (
    <main className="grid min-h-dvh place-items-center bg-slate-100 px-4 py-12">
      <div className="flex max-w-md flex-col gap-3 rounded-xl border border-slate-200 bg-white p-6 text-center">
        <h1 className="text-xl font-semibold text-slate-900">{t('common.notFoundTitle')}</h1>
        <p className="text-sm leading-relaxed text-slate-500">{t('common.notFoundDescription')}</p>
        <Link
          href="/"
          className="mt-2 inline-flex h-10 items-center justify-center rounded-md bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700"
        >
          {t('common.goHome')}
        </Link>
      </div>
    </main>
  );
}
