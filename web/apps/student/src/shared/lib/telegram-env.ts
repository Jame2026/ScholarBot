/**
 * Telegram Mini App environment reads that are safe from any module.
 *
 * This file deliberately does **not** import `@telegram-apps/sdk`: the SDK is heavy and
 * only valid inside the Telegram WebView, so it is dynamically imported from a
 * client-only bridge (`providers/telegram-sdk-bridge.tsx`). Everything here reads the
 * global that Telegram injects, with plain browser fallbacks outside Telegram, so no
 * `'use client'` boundary is needed to use it.
 *
 * Only the two values the sign-in handshake needs live here. Theme, viewport, language
 * and the `startapp` launch parameter are read once by the SDK bridge and published
 * through `useTelegram()` instead — one reader for the SDK-backed values.
 */

/** Minimal shape of the Telegram WebApp global we actually read. */
interface TelegramWebAppLike {
  initData?: string
  openTelegramLink?: (url: string) => void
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
 * Raw `initData` string for the current Mini App session, or `null` outside Telegram.
 *
 * This value is untrusted until the backend verifies its signature (§6).
 */
export function readTelegramInitData(): string | null {
  const value = telegramWebApp()?.initData
  return typeof value === 'string' && value.length > 0 ? value : null
}

/** True when the page is running inside the Telegram client. */
export function isTelegramEnvironment(): boolean {
  return telegramWebApp() !== null
}

/** Opens a t.me link inside Telegram; false when not running in the Mini App. */
export function openTelegramLink(url: string): boolean {
  const open = telegramWebApp()?.openTelegramLink
  if (!open) return false
  open(url)
  return true
}
