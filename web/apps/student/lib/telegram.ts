/**
 * Telegram Mini App helpers that are safe to import from client code.
 *
 * This module deliberately does **not** import `@telegram-apps/sdk`: the SDK is
 * heavy and only valid inside the Telegram WebView, so it is dynamically
 * imported from a client-only bridge component. Everything here works with the
 * global that Telegram injects, with plain browser fallbacks outside Telegram.
 */

/** Minimal shape of the Telegram WebApp global we actually read. */
interface TelegramWebAppLike {
  initData?: string
  initDataUnsafe?: {
    start_param?: string
  }
}

interface TelegramWindow {
  Telegram?: { WebApp?: TelegramWebAppLike }
}

function telegramWebApp(): TelegramWebAppLike | null {
  if (typeof window === 'undefined') {
    return null
  }

  return (window as unknown as TelegramWindow).Telegram?.WebApp ?? null
}

/**
 * Raw `initData` string for the current Mini App session, or `null` outside
 * Telegram. This value is untrusted until the backend verifies its signature.
 */
export function readTelegramInitData(): string | null {
  const value = telegramWebApp()?.initData
  return typeof value === 'string' && value.length > 0 ? value : null
}

/** Launch parameter passed through the bot's `startapp` deep link. */
export function readTelegramStartParam(): string | null {
  const value = telegramWebApp()?.initDataUnsafe?.start_param
  return typeof value === 'string' && value.length > 0 ? value : null
}

/** True when the page is running inside the Telegram client. */
export function isTelegramEnvironment(): boolean {
  return telegramWebApp() !== null
}

/**
 * Deep-link targets encoded in `startapp`.
 *
 * Supported grammar (kept intentionally boring so bot code and the Mini App
 * cannot drift): `lesson_<id>`, `plan_<id>`, `checkout_<orderId>`.
 */
export type StartAppTarget =
  | { readonly kind: 'lesson'; readonly id: string }
  | { readonly kind: 'plan'; readonly id: string }
  | { readonly kind: 'checkout'; readonly id: string }

const START_APP_PREFIXES: readonly { prefix: string; kind: StartAppTarget['kind'] }[] = [
  { prefix: 'lesson_', kind: 'lesson' },
  { prefix: 'plan_', kind: 'plan' },
  { prefix: 'checkout_', kind: 'checkout' },
]

/**
 * Parses a `startapp` payload into a route target.
 *
 * Returns `null` for empty/unknown input rather than guessing, so a malformed
 * deep link lands on the Mini App home screen.
 */
export function parseStartAppParam(raw: string | null | undefined): StartAppTarget | null {
  if (!raw) {
    return null
  }

  const value = raw.trim()

  for (const { prefix, kind } of START_APP_PREFIXES) {
    if (value.startsWith(prefix)) {
      const id = value.slice(prefix.length).trim()

      if (id.length === 0) {
        return null
      }

      return { kind, id }
    }
  }

  return null
}

/** Locale hint from Telegram, if any (`km` or `en` only). */
export function readTelegramLanguageCode(): 'km' | 'en' | null {
  const app = telegramWebApp() as (TelegramWebAppLike & { initDataUnsafe?: { user?: { language_code?: string } } }) | null
  const code = app?.initDataUnsafe?.user?.language_code
  if (code === 'km' || code === 'en') {
    return code
  }
  return null
}
