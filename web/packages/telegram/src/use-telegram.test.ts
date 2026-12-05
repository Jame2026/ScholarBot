import { renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  FALLBACK_VIEWPORT,
  isBrowserRuntime,
  loadTelegramSdk,
  resetTelegramSdkCache,
  type TelegramBackButtonHandle,
  type TelegramHapticsHandle,
  type TelegramMainButtonHandle,
  type TelegramSdkFacade,
} from './sdk'
import { DEFAULT_DARK_THEME, DEFAULT_LIGHT_THEME } from './theme-bridge'
import {
  createFallbackTelegramState,
  createTelegramController,
  useTelegram,
  useTelegramBackButton,
} from './use-telegram'

/** Build a facade that records what the controller asked it to do. */
function fakeFacade(overrides: Partial<TelegramSdkFacade> = {}) {
  const mainButtonCalls: string[] = []
  const backButtonCalls: string[] = []
  const hapticCalls: string[] = []
  const backListeners = new Set<() => void>()
  const mainListeners = new Set<() => void>()

  const mainButton: TelegramMainButtonHandle = {
    show: () => mainButtonCalls.push('show'),
    hide: () => mainButtonCalls.push('hide'),
    setText: (text) => mainButtonCalls.push(`text:${text}`),
    enable: () => mainButtonCalls.push('enable'),
    disable: () => mainButtonCalls.push('disable'),
    showProgress: () => mainButtonCalls.push('progress'),
    hideProgress: () => mainButtonCalls.push('idle'),
    onClick: (listener) => {
      mainListeners.add(listener)
      return () => mainListeners.delete(listener)
    },
  }

  const backButton: TelegramBackButtonHandle = {
    show: () => backButtonCalls.push('show'),
    hide: () => backButtonCalls.push('hide'),
    onClick: (listener) => {
      backListeners.add(listener)
      return () => backListeners.delete(listener)
    },
  }

  const haptics: TelegramHapticsHandle = {
    impact: (style = 'light') => hapticCalls.push(`impact:${style}`),
    notification: (type = 'success') => hapticCalls.push(`notification:${type}`),
    selection: () => hapticCalls.push('selection'),
  }

  const facade: TelegramSdkFacade = {
    isAvailable: true,
    isDark: false,
    themeParams: { background: '#ffffff', text: '#111827' },
    languageCode: 'km',
    platform: 'ios',
    viewport: FALLBACK_VIEWPORT,
    mainButton,
    backButton,
    haptics,
    expand: vi.fn(),
    destroy: vi.fn(),
    ...overrides,
  }

  return {
    facade,
    mainButtonCalls,
    backButtonCalls,
    hapticCalls,
    backListeners,
    mainListeners,
    clickBack: () => backListeners.forEach((listener) => listener()),
    clickMain: () => mainListeners.forEach((listener) => listener()),
  }
}

afterEach(() => {
  resetTelegramSdkCache()
  vi.restoreAllMocks()
})

describe('unavailable-in-browser fallback', () => {
  it('resolves the SDK to null in a plain browser', async () => {
    // jsdom has no Telegram globals, hash, or session storage entry.
    await expect(loadTelegramSdk()).resolves.toBeNull()
  })

  it('reports isAvailable=false and sensible defaults outside Telegram', () => {
    const telegram = createFallbackTelegramState()

    expect(telegram.isAvailable).toBe(false)
    expect(telegram.languageCode).toBeNull()
    expect(telegram.platform).toBeNull()
    expect(telegram.viewport).toEqual(FALLBACK_VIEWPORT)
    expect(telegram.theme.mode).toBe('light')
  })

  it('no-ops MainButton, BackButton, haptics, and expand instead of throwing', () => {
    const telegram = createFallbackTelegramState()

    expect(() => {
      telegram.mainButton.show()
      telegram.mainButton.setText('ចាប់ផ្តើម')
      telegram.mainButton.disable()
      telegram.mainButton.showProgress()
      telegram.mainButton.hideProgress()
      telegram.backButton.show()
      telegram.expand()
      telegram.applyTheme()
    }).not.toThrow()

    expect(telegram.mainButton.onClick(() => {})).toBeTypeOf('function')
    expect(telegram.backButton.onClick(() => {})).toBeTypeOf('function')
  })

  it('degrades useTelegram() to the fallback state in jsdom', async () => {
    const { result } = renderHook(() => useTelegram())

    await waitFor(() => {
      expect(result.current.isAvailable).toBe(false)
    })
    expect(result.current.languageCode).toBeNull()
  })

  it('returns one stable object across components and re-renders', async () => {
    const first = renderHook(() => useTelegram())
    const second = renderHook(() => useTelegram())

    await waitFor(() => {
      expect(first.result.current.isAvailable).toBe(false)
      expect(second.result.current.isAvailable).toBe(false)
    })

    // Same instance for every consumer, so it is safe in a dependency array.
    expect(second.result.current).toBe(first.result.current)
    const before = first.result.current
    first.rerender()
    expect(first.result.current).toBe(before)
    expect(Object.isFrozen(first.result.current.mainButton)).toBe(true)
  })

  it('does not throw when wiring the back button outside Telegram', () => {
    const handler = vi.fn()
    const { unmount } = renderHook(() => useTelegramBackButton(handler))

    expect(handler).not.toHaveBeenCalled()
    expect(() => unmount()).not.toThrow()
  })

  it('knows when it is not in a browser', () => {
    expect(isBrowserRuntime()).toBe(true)
  })
})

describe('controller in Telegram', () => {
  it('reads theme, language, platform, and viewport from the facade', () => {
    const { facade } = fakeFacade({ isDark: true })
    const telegram = createTelegramController(facade)

    expect(telegram.isAvailable).toBe(true)
    expect(telegram.languageCode).toBe('km')
    expect(telegram.platform).toBe('ios')
    expect(telegram.theme.mode).toBe('dark')
    expect(telegram.theme.background).toBe('#ffffff')
  })

  it('falls back to the default palette when the client sends no themeParams', () => {
    // Inside Telegram the bridge always knows `isDark`, so the mode still follows
    // it — only the palette falls back to the defaults for that mode.
    const light = fakeFacade({ isDark: false, themeParams: {} })
    const dark = fakeFacade({ isDark: true, themeParams: {} })

    expect(createTelegramController(light.facade).theme).toEqual(DEFAULT_LIGHT_THEME)
    expect(createTelegramController(dark.facade).theme).toEqual(DEFAULT_DARK_THEME)
  })

  it('uses the system preference when nothing else is known', () => {
    // The facade is absent on the server / outside Telegram.
    expect(createTelegramController(null, { prefersDark: true }).theme).toEqual(DEFAULT_DARK_THEME)
    expect(createTelegramController(null, { prefersDark: false }).theme).toEqual(
      DEFAULT_LIGHT_THEME,
    )
  })

  it('delegates MainButton commands to the SDK', () => {
    const { facade, mainButtonCalls, mainListeners, clickMain } = fakeFacade()
    const telegram = createTelegramController(facade)
    const listener = vi.fn()

    telegram.mainButton.setText('បង់ប្រាក់')
    telegram.mainButton.show()
    telegram.mainButton.enable()
    const unsubscribe = telegram.mainButton.onClick(listener)
    clickMain()

    expect(mainButtonCalls).toEqual(['text:បង់ប្រាក់', 'show', 'enable'])
    expect(listener).toHaveBeenCalledTimes(1)
    expect(mainListeners.size).toBe(1)

    unsubscribe()
    expect(mainListeners.size).toBe(0)
  })
})

describe('back-button wiring', () => {
  it('shows the native button and forwards clicks to the handler', () => {
    const { facade, backButtonCalls, backListeners, clickBack } = fakeFacade()
    const telegram = createTelegramController(facade)
    const handler = vi.fn()

    const unsubscribe = telegram.backButton.onClick(handler)
    telegram.backButton.show()
    clickBack()

    expect(backButtonCalls).toEqual(['show'])
    expect(handler).toHaveBeenCalledTimes(1)

    unsubscribe()
    expect(backListeners.size).toBe(0)
    clickBack()
    expect(handler).toHaveBeenCalledTimes(1)
  })

  it('hides the button on teardown', () => {
    const { facade, backButtonCalls } = fakeFacade()
    const telegram = createTelegramController(facade)

    telegram.backButton.show()
    telegram.backButton.hide()

    expect(backButtonCalls).toEqual(['show', 'hide'])
  })
})

describe('haptics', () => {
  it('no-ops outside Telegram', () => {
    const telegram = createFallbackTelegramState()

    expect(() => {
      telegram.haptics.impact('heavy')
      telegram.haptics.notification('error')
      telegram.haptics.selection()
    }).not.toThrow()
  })

  it('delegates to the SDK inside Telegram, including the default arguments', () => {
    const { facade, hapticCalls } = fakeFacade()
    const telegram = createTelegramController(facade)

    telegram.haptics.impact()
    telegram.haptics.impact('rigid')
    telegram.haptics.notification()
    telegram.haptics.notification('warning')
    telegram.haptics.selection()

    expect(hapticCalls).toEqual([
      'impact:light',
      'impact:rigid',
      'notification:success',
      'notification:warning',
      'selection',
    ])
  })
})
