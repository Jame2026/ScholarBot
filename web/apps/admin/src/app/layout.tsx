import type { Metadata, Viewport } from 'next';
import { Noto_Sans_Khmer, Space_Grotesk, Space_Mono } from 'next/font/google';

import '@/styles/globals.css';
import { adminDefaultLocale } from '@/i18n/messages';
import { getAdminLocale } from '@/i18n/request';
import { adminDirection } from '@/i18n/routing';
import { AppProviders } from '@/providers';

// Self-hosted by next/font at build time: no runtime font CDN, so the CSP stays 'self'.
const bodyFont = Noto_Sans_Khmer({
  subsets: ['khmer', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-admin-body',
  display: 'swap',
});

const displayFont = Space_Grotesk({
  subsets: ['latin'],
  weight: ['600', '700'],
  variable: '--font-admin-display',
  display: 'swap',
});

const monoFont = Space_Mono({
  subsets: ['latin'],
  weight: ['400', '700'],
  variable: '--font-admin-mono',
  display: 'swap',
});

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
    <html
      lang={locale}
      dir={adminDirection(locale)}
      className={`${bodyFont.variable} ${displayFont.variable} ${monoFont.variable}`}
    >
      <body>
        <AppProviders locale={locale}>{children}</AppProviders>
      </body>
    </html>
  );
}
