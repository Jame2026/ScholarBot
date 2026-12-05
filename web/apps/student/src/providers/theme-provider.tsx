'use client'

import { useEffect } from 'react'

export interface Props {
  readonly children: React.ReactNode
}

/**
 * Applies the resolved colour scheme to `<html data-theme>`.
 *
 * The design tokens in `@scholarbot/ui` read `data-theme` (and fall back to the system
 * `prefers-color-scheme` when it is absent), so this provider is the single place that
 * decides light vs dark for the browser surface. The Mini App shell overrides it from
 * Telegram's `themeParams`, which is why this provider yields whenever the Telegram
 * attribute says the WebView is available (FRONTEND_ARCHITECTURE.md §8).
 *
 * It renders nothing and never runs on the server, so it cannot cause a hydration
 * mismatch: the server-rendered markup keeps `data-theme` unset and the CSS media
 * query decides until hydration completes.
 */
export function ThemeProvider({ children }: Props) {
  useEffect(() => {
    const root = document.documentElement
    const media =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null

    const apply = () => {
      // Inside the Telegram WebView the Mini App shell owns the theme.
      if (root.dataset.telegramAvailable === 'true') {
        return
      }

      root.dataset.theme = media?.matches ? 'dark' : 'light'
    }

    apply()
    media?.addEventListener('change', apply)

    return () => {
      media?.removeEventListener('change', apply)
    }
  }, [])

  return children
}
