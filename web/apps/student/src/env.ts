import { z } from 'zod'

/**
 * Environment access for the student app.
 *
 * Two schemas, deliberately kept apart:
 *
 * - `publicEnv` only ever reads `NEXT_PUBLIC_*` values, so it is safe to import
 *   from client components. The Next.js compiler inlines those references.
 * - `getServerEnv()` reads server-only secrets. It is never referenced from a
 *   client module; any accidental call in the browser throws immediately, which
 *   is cheaper to reason about than a bundling accident.
 *
 * Parsing is lazy for the server schema so a missing variable fails at the point
 * of use (an API call) instead of during `next build` of an unrelated page.
 */

const publicEnvSchema = z.object({
  NEXT_PUBLIC_APP_URL: z.string().url().default('http://localhost:3000'),
  NEXT_PUBLIC_TELEGRAM_BOT_USERNAME: z
    .string()
    .regex(/^[A-Za-z0-9_]{4,32}$/)
    .optional(),
})

const serverEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  /**
   * API origin **including** the version prefix, e.g.
   * `https://api.scholarbot.app/api/v1`. No trailing slash.
   */
  API_BASE_URL: z
    .string()
    .url()
    .default('http://127.0.0.1:8080/api/v1')
    .transform((value) => value.replace(/\/+$/, '')),
  /** httpOnly cookie holding the short-lived backend session token. */
  SESSION_COOKIE_NAME: z.string().min(1).default('sb_session'),
  /** Lifetime used for the session cookie when the backend does not send one. */
  SESSION_TTL_SECONDS: z.coerce.number().int().positive().default(60 * 60 * 24 * 7),
  /** Upper bound for a tutor answer, in milliseconds. Surfaced as a Khmer timeout state. */
  TUTOR_TIMEOUT_MS: z.coerce.number().int().positive().default(45_000),
})

export type PublicEnv = z.infer<typeof publicEnvSchema>
export type ServerEnv = z.infer<typeof serverEnvSchema>

function parsePublicEnv(): PublicEnv {
  const parsed = publicEnvSchema.safeParse({
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    NEXT_PUBLIC_TELEGRAM_BOT_USERNAME: process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME || undefined,
  })

  if (!parsed.success) {
    // Public variables are inlined at build time; a bad value is a build-time
    // configuration bug, so fail loudly instead of silently falling back.
    throw new Error(`Invalid public environment: ${z.prettifyError(parsed.error)}`)
  }

  return parsed.data
}

/** Client-safe configuration. */
export const publicEnv: PublicEnv = parsePublicEnv()

let cachedServerEnv: ServerEnv | undefined

/**
 * Validated server configuration. Throws in the browser so a server module
 * imported by mistake can never leak secrets into a client bundle.
 */
export function getServerEnv(): ServerEnv {
  if (typeof window !== 'undefined') {
    throw new Error('getServerEnv() must only be called on the server')
  }

  if (cachedServerEnv) {
    return cachedServerEnv
  }

  const parsed = serverEnvSchema.safeParse({
    NODE_ENV: process.env.NODE_ENV,
    API_BASE_URL: process.env.API_BASE_URL,
    SESSION_COOKIE_NAME: process.env.SESSION_COOKIE_NAME,
    SESSION_TTL_SECONDS: process.env.SESSION_TTL_SECONDS,
    TUTOR_TIMEOUT_MS: process.env.TUTOR_TIMEOUT_MS,
  })

  if (!parsed.success) {
    throw new Error(`Invalid server environment: ${z.prettifyError(parsed.error)}`)
  }

  cachedServerEnv = parsed.data
  return cachedServerEnv
}

/** True when running a production build/serve. */
export function isProduction(): boolean {
  return process.env.NODE_ENV === 'production'
}
