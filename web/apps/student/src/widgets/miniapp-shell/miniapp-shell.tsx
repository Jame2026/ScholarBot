'use client'

import { useEffect } from 'react'

import { useTranslations } from 'next-intl'

import { cn } from '@scholarbot/ui'

import { useTelegram } from '@/providers/telegram-provider'

export interface Props {
  readonly children: React.ReactNode
  /** Show Telegram's back button for this screen. */
  readonly showBackButton?: boolean
}

/**
 * Mini App chrome.
 *
 * Telegram's `themeParams` drive the design-token theme by setting `data-theme` on
 * `<html>`, so the shared surface/foreground tokens flip to the client's colours;
 * outside Telegram the tokens fall back to the system preference
 * (FRONTEND_ARCHITECTURE.md §8). The WebView safe areas are applied through the
 * `.miniapp-safe-area` utility, and Telegram-only UI stays hidden in a browser.
 */
export function MiniAppShell({ children, showBackButton = false }: Props) {
  const t = useTranslations('miniapp.unsupported')
  const { isTelegram, theme, viewport, controls } = useTelegram()

  useEffect(() => {
    const root = document.documentElement

    // Only override the system preference when Telegram told us its theme;
    // otherwise leaving `data-theme` unset lets the CSS media query decide.
    if (isTelegram) {
      root.dataset.theme = theme
    }

    return () => {
      delete root.dataset.theme
    }
  }, [isTelegram, theme])

  useEffect(() => {
    controls.expand()

    if (showBackButton) {
      controls.showBackButton()
    } else {
      controls.hideBackButton()
    }
  }, [controls, showBackButton])

  return (
    <div
      data-telegram-theme={theme}
      data-telegram-available={isTelegram ? 'true' : 'false'}
      className={cn(
        'miniapp-safe-area flex min-h-dvh flex-col bg-surface text-foreground',
      )}
      style={viewport.stableHeight > 0 ? { minHeight: `${viewport.stableHeight}px` } : undefined}
    >
      {isTelegram ? null : (
        <p
          role="note"
          className="border-b border-warning-500/40 bg-warning-500/10 px-4 py-2 text-center text-xs text-warning-600"
        >
          {t('description')}
        </p>
      )}
      <main className="flex min-h-0 flex-1 flex-col px-4 py-4">{children}</main>
    </div>
  )
}
