import type { NextConfig } from 'next'
import createNextIntlPlugin from 'next-intl/plugin'

import { SECURITY_HEADERS } from './src/server/headers'
import { MINIAPP_BASE_PATH } from './src/shared/constants/routes'

/**
 * Unified app build configuration (student + admin in one process).
 *
 * Student pages are rendered mostly on the server so a low-end Android phone on a slow
 * Cambodian network downloads as little JavaScript as possible. Admin pages are
 * desktop-first and mounted at `/admin`. Standalone output is used for the Docker
 * image deployed behind a CDN.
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
    serverActions: {
      allowedOrigins: (process.env.ADMIN_PUBLIC_HOSTS ?? 'localhost:3001,127.0.0.1:3001')
        .split(',')
        .map((host) => host.trim())
        .filter(Boolean),
    },
  },
  images: {
    formats: ['image/avif', 'image/webp'],
  },
  async headers() {
    return [
      {
        source: '/:path((?!admin(?:/|$)).*)',
        headers: [...SECURITY_HEADERS],
      },
      {
        source: '/admin/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
      {
        source: '/:locale' + MINIAPP_BASE_PATH + '/:path*',
        headers: [{ key: 'X-Frame-Options', value: 'ALLOWALL' }],
      },
    ]
  },
}

export default withNextIntl(nextConfig)
