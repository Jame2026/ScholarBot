/**
 * Content Security Policy helpers (FRONTEND_ARCHITECTURE.md §13).
 *
 * The policy is built per request with a nonce in `proxy.ts` and sent both on
 * the request (so Next.js can stamp its own script tags with the nonce) and on
 * the response (so the browser enforces it).
 */

/** Header used to hand the nonce from the proxy to the RSC render pass. */
export const CSP_NONCE_HEADER = 'x-scholarbot-nonce'

/** Header carrying the full policy. */
export const CSP_HEADER = 'Content-Security-Policy'

/**
 * Creates a cryptographically random nonce.
 *
 * Uses the Web Crypto global, which exists in the Node.js runtime used by
 * Next.js 16 proxies and in browsers.
 */
export function createNonce(): string {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)

  let nonce = ''
  for (const byte of bytes) {
    nonce += byte.toString(16).padStart(2, '0')
  }

  return nonce
}

export interface CspOptions {
  readonly nonce: string
  readonly isDev: boolean
  /** Origin of the API (same-origin proxy or a dedicated API host). */
  readonly apiOrigin?: string
}

/**
 * Builds the policy string.
 *
 * Notes on the non-obvious directives:
 * - `style-src` allows inline styles because Tailwind's runtime and Base UI
 *   set element styles; script execution is still nonce-gated.
 * - `frame-ancestors` must allow Telegram so the Mini App can be embedded,
 *   while everything else stays non-embeddable (replacing X-Frame-Options).
 * - `connect-src` includes the API origin and, in development only, the HMR
 *   websocket.
 */
export function buildContentSecurityPolicy(options: CspOptions): string {
  const { nonce, isDev, apiOrigin } = options

  const connectSources = ["'self'", 'https://api.telegram.org']
  if (apiOrigin) {
    connectSources.push(apiOrigin)
  }
  if (isDev) {
    connectSources.push('ws:', 'wss:', 'http://localhost:*', 'http://127.0.0.1:*')
  }

  const scriptSources = [`'nonce-${nonce}'`, "'strict-dynamic'"]
  if (isDev) {
    // React Refresh / Next.js dev tooling evaluates inline scripts.
    scriptSources.push("'unsafe-eval'")
  }

  const directives: ReadonlyArray<readonly [string, readonly string[]]> = [
    ['default-src', ["'self'"]],
    ['base-uri', ["'self'"]],
    ['object-src', ["'none'"]],
    ['form-action', ["'self'"]],
    ['frame-ancestors', ['https://web.telegram.org', 'https://*.telegram.org']],
    ['script-src', scriptSources],
    ['style-src', ["'self'", "'unsafe-inline'"]],
    ['img-src', ["'self'", 'data:', 'blob:', 'https:']],
    ['font-src', ["'self'", 'data:']],
    ['connect-src', connectSources],
    ['worker-src', ["'self'", 'blob:']],
    ['manifest-src', ["'self'"]],
  ]

  const policy = directives.map(([name, values]) => `${name} ${values.join(' ')}`)

  if (!isDev) {
    policy.push('upgrade-insecure-requests')
  }

  return policy.join('; ')
}
