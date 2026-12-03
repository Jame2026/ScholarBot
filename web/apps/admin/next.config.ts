import type { NextConfig } from 'next'

/**
 * Admin dashboard build configuration.
 *
 * The dashboard is a separate app from the student app so its bundle, auth
 * model and desktop-oriented code can never leak into a student page. Standalone
 * output keeps the Docker image small for deployment.
 */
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
    optimizePackageImports: ['@scholarbot/ui', '@scholarbot/utils'],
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
