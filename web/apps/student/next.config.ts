import type { NextConfig } from 'next'
import createNextIntlPlugin from 'next-intl/plugin'

import { SECURITY_HEADERS } from './src/server/headers'
import { MINIAPP_BASE_PATH } from './src/shared/constants/routes'

/**
 * Student app build configuration (Mini App + web app + public site).
 *
 * Rendered mostly on the server so a low-end Android phone on a slow Cambodian network
 * downloads as little JavaScript as possible. Standalone output is used for the Docker
 * image deployed behind a CDN.
 *
 * The header list is imported from `src/server/headers.ts` rather than duplicated here,
 * so the static headers and the proxy's per-request CSP cannot drift.
 */
const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts')

// The admin app runs as its own zone (basePath `/admin`); this app is the single
// public origin and forwards the zone's paths to it. Read at build time.
const adminZoneUrl = (process.env.ADMIN_ZONE_URL ?? 'http://127.0.0.1:3001').replace(/\/+$/, '')

const nextConfig: NextConfig = {
  output: 'standalone',
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: [
    '@scholarbot/api-client',
    '@scholarbot/config',
    '@scholarbot/i18n',
    '@scholarbot/ui',
    '@scholarbot/utils',
  ],
  experimental: {
    optimizePackageImports: ['@scholarbot/ui', '@scholarbot/utils', '@scholarbot/i18n'],
  },
  images: {
    formats: ['image/avif', 'image/webp'],
  },
  async rewrites() {
    return {
      beforeFiles: [
        { source: '/admin', destination: adminZoneUrl + '/admin' },
        { source: '/admin/:path*', destination: adminZoneUrl + '/admin/:path*' },
      ],
    }
  },
  async headers() {
    return [
      {
        // Defence in depth: the proxy also sets CSP with a per-request nonce.
        // The admin zone sends its own (stricter) headers.
        source: '/:path((?!admin(?:/|$)).*)',
        headers: [...SECURITY_HEADERS],
      },
      {
        // The Mini App must be embeddable inside the Telegram WebView.
        source: '/:locale' + MINIAPP_BASE_PATH + '/:path*',
        headers: [{ key: 'X-Frame-Options', value: 'ALLOWALL' }],
      },
    ]
  },
}

export default withNextIntl(nextConfig)
