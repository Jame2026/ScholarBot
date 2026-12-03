import type { Metadata, Viewport } from 'next'
import { Noto_Sans_Khmer } from 'next/font/google'

import { ToastProvider } from '@scholarbot/ui'

import { publicEnv } from '@/lib/env'

import './globals.css'

/**
 * Root layout.
 *
 * Next.js 16 requires `<html>`/`<body>` in the root layout, which sits above the
 * `[locale]` segment; `app/[locale]/layout.tsx` therefore owns the locale
 * providers and syncs `document.documentElement.lang` on the client.
 *
 * Fonts are self-hosted through `next/font` (only the weights the UI uses) with
 * a Khmer system fallback, `display: 'swap'`, so text paints immediately on a
 * slow Cambodian connection.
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
  icons: { icon: '/favicon.ico' },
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
    { media: '(prefers-color-scheme: dark)', color: '#0b1220' },
  ],
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="km" className={khmerFont.variable} suppressHydrationWarning>
      <body className="min-h-dvh bg-surface text-foreground antialiased">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  )
}
