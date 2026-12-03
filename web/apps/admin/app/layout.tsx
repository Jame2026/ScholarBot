import type { Metadata, Viewport } from 'next';

import '@/app/globals.css';
import { AppProviders } from '@/components/AppProviders';
import { getAdminLocale } from '@/lib/i18n';
import { adminDefaultLocale } from '@/lib/messages';

/**
 * Root layout.
 *
 * There is no `[locale]` segment in the back office (unlike the student app):
 * staff are a small, known audience, so the locale comes from a cookie and `km`
 * stays the default. Documents are rendered per request because the session and
 * the CSP nonce are request-scoped.
 */
export const metadata: Metadata = {
  title: {
    default: 'ScholarBot — Back office',
    template: '%s · ScholarBot',
  },
  description: 'ScholarBot staff and support dashboard.',
  robots: { index: false, follow: false },
  referrer: 'strict-origin-when-cross-origin',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getAdminLocale().catch(() => adminDefaultLocale);
  return (
    <html lang={locale} dir="ltr">
      <body>
        <AppProviders locale={locale}>{children}</AppProviders>
      </body>
    </html>
  );
}
