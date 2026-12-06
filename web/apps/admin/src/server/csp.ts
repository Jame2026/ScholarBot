/**
 * Content-Security-Policy construction (FRONTEND_ARCHITECTURE §13).
 *
 * The proxy mints a fresh nonce per document request, sends the policy on the
 * request (so Next.js stamps its own scripts with the nonce) and on the
 * response (so the browser enforces it). Kept pure so the policy string is unit
 * tested without a running server.
 */

export interface CspOptions {
  nonce: string;
  /** `'unsafe-eval'` is only needed by React's dev-time debugging. */
  isDev?: boolean;
  /** Backend origin for `connect-src` when the browser talks to it directly. */
  apiOrigin?: string | undefined;
}

export function createNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

/**
 * Strict policy: no inline script without the nonce, no `unsafe-inline` for
 * styles beyond the nonce (Tailwind ships a stylesheet, not inline styles),
 * framing denied, and form submissions limited to our own origin.
 */
export function buildCspHeader(options: CspOptions): string {
  const { nonce, isDev = false, apiOrigin } = options;
  const scriptSrc = [
    "'self'",
    `'nonce-${nonce}'`,
    "'strict-dynamic'",
    // React's dev-only debugging stack reconstruction uses `eval`.
    ...(isDev ? ["'unsafe-eval'"] : []),
  ].join(' ');
  const connectSrc = ["'self'", ...(apiOrigin ? [apiOrigin] : [])].join(' ');

  const directives: Record<string, string> = {
    'default-src': "'self'",
    'script-src': scriptSrc,
    // Style *elements* stay nonce-gated. Inline `style` attributes are allowed
    // via `style-src-attr` because Base UI writes positional styles on popups and
    // Next's dev overlay needs them; a style attribute cannot execute script, so
    // this keeps the meaningful protection (no injected <style> without nonce)
    // without breaking overlays.
    // In dev, Next's overlay and badge inject unnonced <style> tags. Browsers
    // ignore 'unsafe-inline' while a nonce is listed, so dev drops the nonce.
    'style-src': isDev ? "'self' 'unsafe-inline'" : `'self' 'nonce-${nonce}'`,
    'style-src-attr': "'unsafe-inline'",
    'img-src': "'self' blob: data:",
    'font-src': "'self' data:",
    'connect-src': connectSrc,
    'object-src': "'none'",
    'base-uri': "'self'",
    'form-action': "'self'",
    'frame-ancestors': "'none'",
    'worker-src': "'self' blob:",
    'manifest-src': "'self'",
  };

  const policy = Object.entries(directives)
    .map(([directive, value]) => `${directive} ${value}`)
    .join('; ');

  return isDev ? policy : `${policy}; upgrade-insecure-requests`;
}

/** Extracts the origin of the API base URL so `connect-src` can allow it. */
export function originOf(url: string | undefined): string | undefined {
  if (!url) {
    return undefined;
  }
  try {
    return new URL(url).origin;
  } catch {
    return undefined;
  }
}
