import type { Locale } from '@scholarbot/i18n'

import type { StartAppTarget } from '@/lib/telegram'

/** Colour scheme resolved for the Mini App. */
export type TelegramTheme = 'light' | 'dark'

/** Viewport information exposed to layout code. */
export interface TelegramViewport {
  readonly height: number
  readonly stableHeight: number
  readonly isExpanded: boolean
  readonly safeAreaInsetTop: number
  readonly safeAreaInsetBottom: number
}

/** UI state mirrored from Telegram, with browser-safe defaults. */
export interface TelegramUiState {
  /** False in a normal browser, so Telegram-only UI can be hidden. */
  readonly available: boolean
  readonly theme: TelegramTheme
  readonly viewport: TelegramViewport
  /** Telegram UI language hint, when it is one we serve. */
  readonly languageCode: Locale | null
  /** Raw `startapp` payload (deep link target source). */
  readonly startParam: string | null
}

/** Imperative Telegram capabilities exposed through `useTelegram()`. */
export interface TelegramControls {
  showBackButton: () => void
  hideBackButton: () => void
  showMainButton: (options: {
    readonly text: string
    readonly onClick: () => void
    readonly isEnabled?: boolean
  }) => void
  hideMainButton: () => void
  setMainButtonLoading: (loading: boolean) => void
  hapticImpact: (style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft') => void
  hapticSelection: () => void
  hapticNotification: (type: 'error' | 'success' | 'warning') => void
  expand: () => void
  close: () => void
}

/** Default state outside Telegram: system colour scheme, browser viewport. */
export const DEFAULT_TELEGRAM_STATE: TelegramUiState = {
  available: false,
  theme: 'light',
  viewport: {
    height: 0,
    stableHeight: 0,
    isExpanded: false,
    safeAreaInsetTop: 0,
    safeAreaInsetBottom: 0,
  },
  languageCode: null,
  startParam: null,
}

/** Resolves a `startapp` target into an app path. */
export function startAppHref(target: StartAppTarget, locale: Locale): string {
  switch (target.kind) {
    case 'lesson':
      return `/${locale}/lessons/${target.id}`
    case 'plan':
      return `/${locale}/subscription#plan-${target.id}`
    case 'checkout':
      return `/${locale}/checkout/${target.id}`
    default:
      return `/${locale}`
  }
}
