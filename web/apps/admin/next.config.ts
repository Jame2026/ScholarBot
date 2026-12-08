import type { NextConfig } from 'next'

import { ADMIN_BASE_PATH } from './src/shared/constants/routes'

/**
 * Admin dashboard build configuration.
 *
 * The dashboard is a separate app from the student app so its bundle, auth
 * model and desktop-oriented code can never leak into a student page. Standalone
 * output keeps the Docker image small for deployment.
 */
// Origins the student app serves the admin zone from (see its `/admin` rewrite).
const publicOrigins = (process.env.ADMIN_PUBLIC_HOSTS ?? 'localhost:3001,127.0.0.1:3001')
  .split(',')
  .map((host) => host.trim())
  .filter(Boolean)

const nextConfig: NextConfig = {
  output: 'standalone',
  basePath: ADMIN_BASE_PATH,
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
    optimizePackageImports: ['@scholarbot/ui', '@scholarbot/utils'],
    serverActions: { allowedOrigins: publicOrigins },
  },
  async headers() {
    return [
      {
        // Defence in depth: the proxy also sets CSP with a per-request nonce.
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
    ]
  },
}

export default nextConfig
