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
  async headers() {
    return [
      {
        // Defence in depth: the proxy also sets CSP with a per-request nonce.
        source: '/:path*',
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
