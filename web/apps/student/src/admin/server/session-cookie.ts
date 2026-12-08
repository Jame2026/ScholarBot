/**
 * Pure session-cookie helpers: no `next/headers`, no `server-only`.
 *
 * Kept dependency-free so the same code runs in the Next.js proxy (Node runtime),
 * Server Actions, Route Handlers and unit tests. The cookie value is opaque to the
 * browser: `base64url(payload).base64url(hmacSha256(payload))`.
 */
export const SESSION_COOKIE_NAME = 'sb_admin_session';
export const CSRF_COOKIE_NAME = 'sb_admin_csrf';

export const STAFF_ROLES = ['admin', 'support'] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export interface SessionPayload {
  /** Backend bearer token. Never leaves the server (httpOnly cookie). */
  token: string;
  userPublicId: string;
  displayName: string;
  role: StaffRole;
  /** Unix epoch seconds. */
  issuedAt: number;
  /** Unix epoch seconds. */
  expiresAt: number;
}

export function isStaffRole(value: unknown): value is StaffRole {
  return value === 'admin' || value === 'support';
}

/** Opening the dashboard requires this permission. */
export const DASHBOARD_PERMISSION = 'dashboard:read';

/**
 * Derives the dashboard's UI role from the permissions the backend returned at
 * login. Without `dashboard:read` the account gets no dashboard session.
 */
export function staffRoleFromPermissions(permissions: readonly string[]): StaffRole | null {
  if (!permissions.includes(DASHBOARD_PERMISSION)) {
    return null;
  }
  return permissions.includes('role:assign') ? 'admin' : 'support';
}

/** Only admins may use destructive/privileged actions; support is read-only. */
export function canManageSensitiveActions(role: StaffRole): boolean {
  return role === 'admin';
}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(value: string): Uint8Array | null {
  try {
    const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    textEncoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
}

async function hmacSha256(secret: string, value: string): Promise<Uint8Array> {
  const key = await importHmacKey(secret);
  const signature = await crypto.subtle.sign('HMAC', key, textEncoder.encode(value));
  return new Uint8Array(signature);
}

/** Constant-time-ish comparison; avoids leaking the first differing byte. */
export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) {
    return false;
  }
  let mismatch = 0;
  for (let i = 0; i < a.length; i += 1) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return mismatch === 0;
}

function isSessionPayload(value: unknown): value is SessionPayload {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as Partial<SessionPayload>;
  return (
    typeof candidate.token === 'string' &&
    candidate.token.length > 0 &&
    typeof candidate.userPublicId === 'string' &&
    candidate.userPublicId.length > 0 &&
    typeof candidate.displayName === 'string' &&
    isStaffRole(candidate.role) &&
    typeof candidate.issuedAt === 'number' &&
    Number.isFinite(candidate.issuedAt) &&
    typeof candidate.expiresAt === 'number' &&
    Number.isFinite(candidate.expiresAt)
  );
}

export function isSessionExpired(payload: SessionPayload, nowMs: number = Date.now()): boolean {
  return payload.expiresAt * 1000 <= nowMs;
}

export async function signSession(payload: SessionPayload, secret: string): Promise<string> {
  const encoded = bytesToBase64Url(textEncoder.encode(JSON.stringify(payload)));
  const signature = await hmacSha256(secret, encoded);
  return `${encoded}.${bytesToBase64Url(signature)}`;
}

/**
 * Verifies structure, HMAC signature and expiry. Returns `null` for anything that
 * does not fully check out so callers never handle a partially trusted payload.
 */
export async function verifySession(
  rawCookie: string | undefined,
  secret: string,
  nowMs: number = Date.now(),
): Promise<SessionPayload | null> {
  if (!rawCookie) {
    return null;
  }
  const separator = rawCookie.lastIndexOf('.');
  if (separator <= 0) {
    return null;
  }
  const encodedPayload = rawCookie.slice(0, separator);
  const encodedSignature = rawCookie.slice(separator + 1);
  const providedSignature = base64UrlToBytes(encodedSignature);
  if (!providedSignature) {
    return null;
  }
  const expectedSignature = await hmacSha256(secret, encodedPayload);
  if (
    providedSignature.length !== expectedSignature.length ||
    !timingSafeEqual(bytesToBase64Url(providedSignature), bytesToBase64Url(expectedSignature))
  ) {
    return null;
  }
  const payloadBytes = base64UrlToBytes(encodedPayload);
  if (!payloadBytes) {
    return null;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(textDecoder.decode(payloadBytes));
  } catch {
    return null;
  }
  if (!isSessionPayload(parsed) || isSessionExpired(parsed, nowMs)) {
    return null;
  }
  return parsed;
}

export function createCsrfToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return bytesToBase64Url(bytes);
}

export function csrfTokensMatch(
  cookieToken: string | undefined,
  submittedToken: string | undefined,
): boolean {
  if (!cookieToken || !submittedToken) {
    return false;
  }
  return timingSafeEqual(cookieToken, submittedToken);
}

/**
 * Same-origin guard for mutations. `allowedOrigin` pins the deployment origin when
 * configured (recommended behind a proxy); otherwise Host + protocol are compared.
 */
export function isAllowedOrigin(input: {
  origin: string | null;
  host: string | null;
  forwardedProto: string | null;
  allowedOrigin?: string | undefined;
}): boolean {
  if (!input.origin) {
    return false;
  }
  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(input.origin);
  } catch {
    return false;
  }
  if (input.allowedOrigin) {
    try {
      return parsedOrigin.origin === new URL(input.allowedOrigin).origin;
    } catch {
      return false;
    }
  }
  if (!input.host) {
    return false;
  }
  const protocol = input.forwardedProto?.split(',')[0]?.trim() ?? 'https:';
  const expectedProtocol = protocol.endsWith(':') ? protocol : `${protocol}:`;
  return parsedOrigin.host === input.host && parsedOrigin.protocol === expectedProtocol;
}
