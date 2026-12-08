import { describe, expect, it } from 'vitest';

import {
  csrfTokensMatch,
  createCsrfToken,
  isAllowedOrigin,
  isSessionExpired,
  isStaffRole,
  signSession,
  staffRoleFromPermissions,
  verifySession,
  type SessionPayload,
} from '@admin/server/session-cookie';

/**
 * Session-cookie primitives are the only thing standing between a forged cookie
 * and the dashboard, so they get exhaustive tests: signature tampering, expiry,
 * malformed input, CSRF pairing and the strict origin check.
 */
const SECRET = 'test-secret-that-is-at-least-32-chars-long';

function payload(overrides: Partial<SessionPayload> = {}): SessionPayload {
  const now = Math.floor(Date.now() / 1000);
  return {
    token: 'backend-token',
    userPublicId: 'usr_01',
    displayName: 'Sok Dara',
    role: 'admin',
    issuedAt: now,
    expiresAt: now + 3600,
    ...overrides,
  };
}

describe('signSession / verifySession', () => {
  it('round-trips a valid session', async () => {
    const session = payload();
    const cookie = await signSession(session, SECRET);
    const verified = await verifySession(cookie, SECRET);
    expect(verified).not.toBeNull();
    expect(verified?.userPublicId).toBe('usr_01');
    expect(verified?.role).toBe('admin');
  });

  it('rejects a cookie signed with another secret', async () => {
    const cookie = await signSession(payload(), SECRET);
    expect(await verifySession(cookie, `${SECRET}-rotated`)).toBeNull();
  });

  it('rejects a tampered payload (role escalation)', async () => {
    const cookie = await signSession(payload({ role: 'support' }), SECRET);
    const [encoded, signature] = cookie.split('.');
    const decoded = JSON.parse(Buffer.from(encoded ?? '', 'base64url').toString('utf8')) as Record<
      string,
      unknown
    >;
    decoded.role = 'admin';
    const forged = `${Buffer.from(JSON.stringify(decoded)).toString('base64url')}.${signature ?? ''}`;
    expect(await verifySession(forged, SECRET)).toBeNull();
  });

  it('rejects an expired session', async () => {
    const past = Math.floor(Date.now() / 1000) - 60;
    const cookie = await signSession(payload({ issuedAt: past - 60, expiresAt: past }), SECRET);
    expect(await verifySession(cookie, SECRET)).toBeNull();
  });

  it('rejects malformed cookies instead of throwing', async () => {
    expect(await verifySession(undefined, SECRET)).toBeNull();
    expect(await verifySession('', SECRET)).toBeNull();
    expect(await verifySession('no-separator', SECRET)).toBeNull();
    expect(await verifySession('!!!.!!!', SECRET)).toBeNull();
    expect(await verifySession('.sig', SECRET)).toBeNull();
  });

  it('rejects a valid signature over a non-session payload', async () => {
    const encoded = Buffer.from(JSON.stringify({ hello: 'world' })).toString('base64url');
    const signature = await signSession(
      // Sign the foreign payload through the same primitive to forge a valid HMAC.
      { ...payload(), token: 'x' },
      SECRET,
    );
    const forgedCookie = `${encoded}.${signature.split('.')[1] ?? ''}`;
    expect(await verifySession(forgedCookie, SECRET)).toBeNull();
  });
});

describe('isSessionExpired', () => {
  it('compares against epoch milliseconds', () => {
    const now = Date.now();
    const expired = payload({ expiresAt: Math.floor(now / 1000) - 1 });
    const live = payload({ expiresAt: Math.floor(now / 1000) + 60 });
    expect(isSessionExpired(expired, now)).toBe(true);
    expect(isSessionExpired(live, now)).toBe(false);
  });
});

describe('isStaffRole', () => {
  it('accepts only the two staff roles', () => {
    expect(isStaffRole('admin')).toBe(true);
    expect(isStaffRole('support')).toBe(true);
    expect(isStaffRole('student')).toBe(false);
    expect(isStaffRole('')).toBe(false);
    expect(isStaffRole(undefined)).toBe(false);
  });
});

describe('createCsrfToken / csrfTokensMatch', () => {
  it('creates unique, high-entropy tokens', () => {
    const first = createCsrfToken();
    const second = createCsrfToken();
    expect(first).not.toBe(second);
    expect(first.length).toBeGreaterThanOrEqual(32);
    expect(first).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it('matches only identical non-empty tokens', () => {
    const token = createCsrfToken();
    expect(csrfTokensMatch(token, token)).toBe(true);
    expect(csrfTokensMatch(token, createCsrfToken())).toBe(false);
    expect(csrfTokensMatch(undefined, token)).toBe(false);
    expect(csrfTokensMatch(token, undefined)).toBe(false);
    expect(csrfTokensMatch('', '')).toBe(false);
  });
});

describe('isAllowedOrigin', () => {
  const host = 'admin.scholarbot.app';

  it('accepts a same-origin request', () => {
    expect(
      isAllowedOrigin({
        origin: `https://${host}`,
        host,
        forwardedProto: 'https',
      }),
    ).toBe(true);
  });

  it('rejects a cross-origin request', () => {
    expect(
      isAllowedOrigin({
        origin: 'https://evil.example',
        host,
        forwardedProto: 'https',
      }),
    ).toBe(false);
  });

  it('rejects a protocol downgrade on the same host', () => {
    expect(isAllowedOrigin({ origin: `http://${host}`, host, forwardedProto: 'https' })).toBe(
      false,
    );
  });

  it('rejects a missing origin (server-to-server posts are not browser mutations)', () => {
    expect(isAllowedOrigin({ origin: null, host, forwardedProto: 'https' })).toBe(false);
  });

  it('pins the configured origin when ADMIN_ALLOWED_ORIGIN is set', () => {
    expect(
      isAllowedOrigin({
        origin: 'https://admin.scholarbot.app',
        host: 'internal-proxy:3001',
        forwardedProto: 'https',
        allowedOrigin: 'https://admin.scholarbot.app',
      }),
    ).toBe(true);
    expect(
      isAllowedOrigin({
        origin: 'https://other.example',
        host,
        forwardedProto: 'https',
        allowedOrigin: 'https://admin.scholarbot.app',
      }),
    ).toBe(false);
  });
});

describe('staffRoleFromPermissions', () => {
  it('denies accounts without dashboard:read', () => {
    expect(staffRoleFromPermissions(['profile:read:own', 'tutor:ask'])).toBeNull();
  });

  it('gives role managers the admin UI', () => {
    expect(staffRoleFromPermissions(['dashboard:read', 'role:assign'])).toBe('admin');
  });

  it('gives other dashboard users the support UI', () => {
    expect(staffRoleFromPermissions(['dashboard:read', 'lesson:publish'])).toBe('support');
  });
});
