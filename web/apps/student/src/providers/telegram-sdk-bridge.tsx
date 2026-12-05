'use client'

import { useCallback, useContext, useEffect, useRef } from 'react'

import {
  backButton,
  hapticFeedback,
  init,
  initData,
  isTMA,
  mainButton,
  miniApp,
  themeParams,
  viewport,
} from '@telegram-apps/sdk'
import { useRouter } from 'next/navigation'

import { TelegramContext, type TelegramContextValue } from './telegram-provider'
import type { TelegramTheme, TelegramControls } from './telegram-types'

/** Runs an SDK method, ignoring "not supported in this client" failures. */
function safe(action: () => void): void {
  try {
    action()
  } catch {
    // Older Telegram clients do not implement every Mini App method (Back Button
    // is v6.1+, some theme keys v7.10+). A missing capability must degrade, never
    // crash the screen.
  }
}

/**
 * Telegram SDK bridge.
 *
 * This module is the only place that imports `@telegram-apps/sdk`, and it is
 * loaded through `next/dynamic` with `ssr: false` inside a client component, so
 * the SDK never runs during server rendering and never ships to browser-only
 * visitors. It publishes theme/viewport/language into `TelegramProvider` and
 * installs the MainButton/BackButton adapters exposed by `useTelegram()`.
 *
 * Theme resolution: Telegram's `themeParams` win inside the WebView; outside it
 * the system preference is used, and both are re-read on change.
 */
export function TelegramSdkBridge() {
  const context = useContext(TelegramContext)
  const router = useRouter()
  const mainButtonHandler = useRef<(() => void) | null>(null)

  const { updateState, updateViewport, setControls } = context ?? ({} as TelegramContextValue)

  const syncState = useCallback(() => {
    const inTelegram = isTMA()
    const systemPrefersDark =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-color-scheme: dark)').matches
        : false

    const theme: TelegramTheme = inTelegram
      ? themeParams.isDark()
        ? 'dark'
        : 'light'
      : systemPrefersDark
        ? 'dark'
        : 'light'

    const languageCode = initData.user()?.language_code

    updateState?.({
      available: inTelegram,
      theme,
      languageCode: languageCode === 'km' || languageCode === 'en' ? languageCode : null,
      startParam: initData.startParam() ?? null,
    })

    updateViewport?.({
      height: viewport.height(),
      stableHeight: viewport.stableHeight(),
      isExpanded: viewport.isExpanded(),
      safeAreaInsetTop: viewport.safeAreaInsetTop(),
      safeAreaInsetBottom: viewport.safeAreaInsetBottom(),
    })
  }, [updateState, updateViewport])

  useEffect(() => {
    if (!context) {
      return
    }

    let cleanup: () => void = () => undefined
    try {
      cleanup = init()
    } catch {
      cleanup = () => undefined
    }

    safe(() => themeParams.mountSync())
    safe(() => miniApp.mountSync())
    safe(() => viewport.mount())
    safe(() => backButton.mount())
    safe(() => mainButton.mount())
    safe(() => miniApp.ready())

    syncState()

    const unsubscribers: Array<() => void> = []

    try {
      unsubscribers.push(themeParams.isDark.sub(syncState))
    } catch {
      // Theme signal unavailable in this client.
    }
    try {
      unsubscribers.push(viewport.height.sub(syncState))
    } catch {
      // Viewport signal unavailable.
    }
    try {
      unsubscribers.push(viewport.stableHeight.sub(syncState))
    } catch {
      // Viewport signal unavailable.
    }

    // Outside Telegram, follow the OS colour scheme (the documented fallback).
    const mediaQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null
    if (mediaQuery) {
      mediaQuery.addEventListener('change', syncState)
      unsubscribers.push(() => mediaQuery.removeEventListener('change', syncState))
    }

    // Telegram's native back button maps onto the app router (§8).
    let offBackClick: (() => void) | undefined
    try {
      offBackClick = backButton.onClick(() => router.back())
    } catch {
      offBackClick = undefined
    }

    let offMainClick: (() => void) | undefined
    try {
      offMainClick = mainButton.onClick(() => mainButtonHandler.current?.())
    } catch {
      offMainClick = undefined
    }

    const controls: TelegramControls = {
      showBackButton: () => safe(() => backButton.show()),
      hideBackButton: () => safe(() => backButton.hide()),
      showMainButton: ({ text, onClick, isEnabled }) => {
        mainButtonHandler.current = onClick
        safe(() =>
          mainButton.setParams({
            text,
            isVisible: true,
            isEnabled: isEnabled ?? true,
            isLoaderVisible: false,
          }),
        )
      },
      hideMainButton: () => {
        mainButtonHandler.current = null
        safe(() => mainButton.setParams({ isVisible: false }))
      },
      setMainButtonLoading: (loading) =>
        safe(() => mainButton.setParams({ isLoaderVisible: loading, isEnabled: !loading })),
      hapticImpact: (style) => safe(() => hapticFeedback.impactOccurred(style)),
      hapticSelection: () => safe(() => hapticFeedback.selectionChanged()),
      hapticNotification: (type) => safe(() => hapticFeedback.notificationOccurred(type)),
      expand: () => safe(() => viewport.expand()),
      close: () => safe(() => miniApp.close()),
    }

    setControls(controls)

    return () => {
      cleanup()
      offBackClick?.()
      offMainClick?.()

      for (const unsubscribe of unsubscribers) {
        unsubscribe()
      }

      setControls(null)
    }
  }, [context, router, setControls, syncState])

  return null
}
