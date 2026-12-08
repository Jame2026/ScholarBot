import type { Metadata, Viewport } from 'next';
import { Noto_Sans_Khmer, Space_Grotesk, Space_Mono } from 'next/font/google';

import '@admin/styles/globals.css';
import { adminDefaultLocale } from '@admin/i18n/messages';
import { getAdminLocale } from '@admin/i18n/request';
import { adminDirection } from '@admin/i18n/routing';
import { AppProviders } from '@admin/providers';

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

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const locale = await getAdminLocale().catch(() => adminDefaultLocale);
  return (
    <div
      lang={locale}
      dir={adminDirection(locale)}
      className={`${bodyFont.variable} ${displayFont.variable} ${monoFont.variable}`}
    >
      <AppProviders locale={locale}>{children}</AppProviders>
    </div>
  );
}
