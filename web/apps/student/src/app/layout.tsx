import type { Metadata, Viewport } from 'next'
import { Noto_Sans_Khmer } from 'next/font/google'

import { publicEnv } from '@/env'
import { ToastProvider } from '@/providers/toast-provider'

import '../styles/globals.css'

/**
 * Root layout.
 *
 * Next.js 16 requires `<html>`/`<body>` in the root layout, which sits above the
 * `[locale]` segment; `app/[locale]/layout.tsx` therefore owns the locale and theme
 * providers and syncs `document.documentElement.lang` on the client.
 *
 * Fonts are self-hosted through `next/font` (only the weights the UI uses) with a Khmer
 * system fallback and `display: 'swap'`, so text paints immediately on a slow Cambodian
 * connection and stacked diacritics get enough line box to avoid clipping (§7).
 */
const khmerFont = Noto_Sans_Khmer({
  subsets: ['khmer', 'latin'],
  weight: ['400', '500', '700'],
  display: 'swap',
  variable: '--font-noto-khmer',
  fallback: ['Khmer OS Battambang', 'Khmer OS', 'system-ui', 'sans-serif'],
  preload: true,
})

export const metadata: Metadata = {
  metadataBase: new URL(publicEnv.NEXT_PUBLIC_APP_URL),
  applicationName: 'ScholarBot',
  formatDetection: { telephone: false, email: false, address: false },
  icons: { icon: '/icon.svg' },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // Telegram's WebView handles its own zoom; keeping user zoom available is an
  // accessibility requirement, so we do not disable it.
  maximumScale: 5,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#0f1117' },
  ],
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="km" className={khmerFont.variable} suppressHydrationWarning>
      <body className="min-h-dvh bg-surface text-foreground antialiased" suppressHydrationWarning>
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  )
}
