/**
 * `useTelegram()` — theme, viewport, language, MainButton, BackButton, haptics.
 *
 * Two layers, deliberately:
 *
 * - {@link createTelegramController} is an ordinary object with the same shape
 *   whether or not Telegram is present. Unavailable features become no-ops, which
 *   is what lets a component call `telegram.mainButton.show()` without a guard
 *   (FRONTEND_ARCHITECTURE.md §8: "anything unavailable outside Telegram has a
 *   browser fallback or is hidden").
 * - {@link useTelegram} is the thin React binding. It returns one stable object
 *   per app because the controller is cached at module scope; re-renders do not
 *   produce a new identity, so it is safe in dependency arrays.
 *
 * Everything here is client-only (`'use client'`): the SDK is imported lazily and
 * only in the browser.
 */

'use client'

import { useEffect, useState } from 'react'

import {
  FALLBACK_VIEWPORT,
  isBrowserRuntime,
  loadTelegramSdk,
  type TelegramBackClickListener,
  type TelegramBackButtonHandle,
  type TelegramHapticsHandle,
  type TelegramMainButtonHandle,
  type TelegramSdkFacade,
  type TelegramThemeParams,
  type TelegramViewport,
} from './sdk'
import {
  applyTelegramTheme,
  prefersDarkColorScheme,
  resolveTelegramTheme,
  themeClassName,
  type TelegramTheme,
} from './theme-bridge'

/** Snapshot of the Mini App environment handed to components. */
export interface TelegramState {
  /** False on the server and in any browser that is not inside Telegram. */
  isAvailable: boolean
  /** Resolved palette; always present, with the system/Telegram choice applied. */
  theme: TelegramTheme
  /** Viewport in CSS pixels; all zeros outside Telegram. */
  viewport: TelegramViewport
  /** Telegram user's language code (`km`, `en`, ...), or `null` when unknown. */
  languageCode: string | null
  /** Client platform (`ios`, `android`, `tdesktop`, ...), or `null`. */
  platform: string | null
  /** Main Button controls; no-ops when unavailable. */
  mainButton: TelegramMainButtonHandle
  /** Back Button controls; no-ops when unavailable. */
  backButton: TelegramBackButtonHandle
  /** Haptic feedback; no-ops when unavailable (and on unsupported clients). */
  haptics: TelegramHapticsHandle
  /** Grow to full height; no-op when unavailable. */
  expand: () => void
  /** Apply {@link theme} to `document.documentElement` (classes, dataset, CSS vars). */
  applyTheme: () => void
}

/** No-op Main Button used outside Telegram. Frozen so a component cannot mutate the shared fallback. */
export const NOOP_MAIN_BUTTON: TelegramMainButtonHandle = Object.freeze({
  show: () => {},
  hide: () => {},
  setText: () => {},
  enable: () => {},
  disable: () => {},
  showProgress: () => {},
  hideProgress: () => {},
  onClick: () => () => {},
})

/** No-op Back Button used outside Telegram. */
export const NOOP_BACK_BUTTON: TelegramBackButtonHandle = Object.freeze({
  show: () => {},
  hide: () => {},
  onClick: () => () => {},
})

/** No-op haptics used outside Telegram. */
export const NOOP_HAPTICS: TelegramHapticsHandle = Object.freeze({
  impact: () => {},
  notification: () => {},
  selection: () => {},
})

/**
 * Build the controller.
 *
 * `facade === null` means "not inside Telegram" (or the SDK failed to load), which
 * produces the degraded-but-safe object described above.
 */
export function createTelegramController(
  facade: TelegramSdkFacade | null,
  options: { prefersDark?: boolean } = {},
): TelegramState {
  const prefersDark = options.prefersDark ?? false

  if (facade === null) {
    return {
      isAvailable: false,
      theme: resolveTelegramTheme(undefined, { prefersDark }),
      viewport: FALLBACK_VIEWPORT,
      languageCode: null,
      platform: null,
      mainButton: NOOP_MAIN_BUTTON,
      backButton: NOOP_BACK_BUTTON,
      haptics: NOOP_HAPTICS,
      expand: () => {},
      applyTheme: () => {},
    }
  }

  const theme = resolveTelegramTheme(facade.themeParams, {
    isDark: facade.isDark,
    prefersDark,
  })

  return {
    isAvailable: facade.isAvailable,
    theme,
    viewport: facade.viewport,
    languageCode: facade.languageCode,
    platform: facade.platform,
    mainButton: facade.mainButton,
    backButton: facade.backButton,
    haptics: facade.haptics,
    expand: () => facade.expand(),
    applyTheme: () => {
      applyTelegramTheme(theme)
    },
  }
}

/** The state used during SSR and on the first client render, before the SDK loads. */
export function createFallbackTelegramState(prefersDark = false): TelegramState {
  return createTelegramController(null, { prefersDark })
}

let controllerPromise: Promise<TelegramState> | null = null
/** One controller for the whole app: stable identity for dependency arrays. */
let controller: TelegramState = createFallbackTelegramState()

/** Resolve (once) the real controller, or keep the fallback outside Telegram. */
async function resolveController(): Promise<TelegramState> {
  if (controllerPromise === null) {
    controllerPromise = loadTelegramSdk().then((facade) => {
      controller = createTelegramController(facade, {
        prefersDark: prefersDarkColorScheme(),
      })
      return controller
    })
  }

  return controllerPromise
}

/**
 * Read the Telegram environment.
 *
 * Returns a referentially stable object: the same instance is returned on every
 * render, and it is replaced only once, when the SDK finishes loading. On the
 * server and outside Telegram it stays on the fallback (no-ops) for the lifetime of
 * the page.
 */
export function useTelegram(): TelegramState {
  const [state, setState] = useState<TelegramState>(() => controller)

  useEffect(() => {
    if (!isBrowserRuntime()) return

    let active = true
    void resolveController().then((next) => {
      if (active && next !== state) setState(next)
    })

    return () => {
      active = false
    }
    // `state` is intentionally absent: this effect runs once per mount and the
    // comparison only guards against a redundant re-render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return state
}

/**
 * Wire a handler to Telegram's Back Button for as long as the component is mounted.
 *
 * `visible = false` hides the native button (the app has its own header back
 * affordance there), and outside Telegram the whole thing is a no-op.
 */
export function useTelegramBackButton(handler: TelegramBackClickListener, visible = true): void {
  const telegram = useTelegram()

  useEffect(() => {
    const button = telegram.backButton
    const unsubscribe = button.onClick(() => handler())

    if (visible) button.show()
    else button.hide()

    return () => {
      unsubscribe()
      button.hide()
    }
  }, [telegram.backButton, handler, visible])
}

/**
 * Keep the resolved Telegram theme applied to `<html>`.
 *
 * Runs after mount so SSR never touches `document`, and re-applies when the theme
 * object changes (a Telegram theme switch).
 */
export function useTelegramTheme(): TelegramTheme {
  const telegram = useTelegram()

  useEffect(() => {
    telegram.applyTheme()
  }, [telegram])

  return telegram.theme
}

/** Re-exported so consumers can type their own helpers without importing the SDK. */
export type {
  TelegramBackClickListener,
  TelegramHapticsHandle,
  TelegramMainButtonHandle,
  TelegramThemeParams,
  TelegramViewport,
}

/** Expose the class name helper to keep components free of `theme-bridge` imports. */
export { themeClassName }
