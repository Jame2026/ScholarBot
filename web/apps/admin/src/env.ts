import 'server-only';
import { z } from 'zod';

/**
 * Server environment, validated once on first use with Zod (fail fast).
 * Only this module (and server-only modules importing it) may read `process.env`.
 */
const serverEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  /** Backend origin, e.g. `http://localhost:8080`. Admin routes live under `/admin/v1`. */
  ADMIN_API_BASE_URL: z.string().url(),
  /** HMAC key for the opaque session cookie. 32+ chars, rotate via secret manager. */
  ADMIN_SESSION_SECRET: z.string().min(32),
  ADMIN_SESSION_TTL_SECONDS: z.coerce.number().int().positive().max(86_400).default(28_800),
  /** Pin the exact origin allowed to post Server Actions (behind proxies/CDN). */
  ADMIN_ALLOWED_ORIGIN: z.string().url().optional(),
  /** Force cookie `Secure`; defaults to true outside development/test. */
  ADMIN_COOKIE_SECURE: z.enum(['true', 'false']).optional(),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

let cachedEnv: ServerEnv | null = null;

export function getEnv(): ServerEnv {
  if (cachedEnv) {
    return cachedEnv;
  }
  const parsed = serverEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid admin environment configuration: ${details}`);
  }
  cachedEnv = parsed.data;
  return cachedEnv;
}

export function getAdminApiBaseUrl(): string {
  const base = getEnv().ADMIN_API_BASE_URL.replace(/\/+$/, '');
  return `${base}/admin/v1`;
}

/**
 * Public (student-facing) API base, used for reference data the admin dashboard
 * reads from a shared endpoint — currently the plan catalogue at `/plans`, which
 * the backend deliberately mounts outside `/admin/v1` because student clients read
 * the same rows.
 */
export function getPublicApiBaseUrl(): string {
  const base = getEnv().ADMIN_API_BASE_URL.replace(/\/+$/, '');
  return `${base}/api/v1`;
}

export function shouldUseSecureCookies(): boolean {
  const env = getEnv();
  if (env.ADMIN_COOKIE_SECURE) {
    return env.ADMIN_COOKIE_SECURE === 'true';
  }
  return env.NODE_ENV === 'production';
}
