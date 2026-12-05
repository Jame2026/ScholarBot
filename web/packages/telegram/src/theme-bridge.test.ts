import { describe, expect, it } from 'vitest'

import {
  applyTelegramTheme,
  DEFAULT_DARK_THEME,
  DEFAULT_LIGHT_THEME,
  hexLuminance,
  isDarkHex,
  prefersDarkColorScheme,
  resolveTelegramTheme,
  resolveThemeMode,
  THEME_CSS_VARIABLES,
  themeClassName,
  themeCssVariables,
} from './theme-bridge'

describe('resolveThemeMode', () => {
  it('trusts Telegram isDark when the bridge reports it', () => {
    expect(resolveThemeMode({}, { isDark: true })).toBe('dark')
    expect(resolveThemeMode({}, { isDark: false })).toBe('light')
  })

  it('infers the mode from the background colour when isDark is absent', () => {
    expect(resolveThemeMode({ background: '#000000' })).toBe('dark')
    expect(resolveThemeMode({ background: '#ffffff' })).toBe('light')
    expect(resolveThemeMode({ background: '#17212b' })).toBe('dark')
    expect(resolveThemeMode({ background: '#f0f0f0' })).toBe('light')
  })

  it('falls back to the system preference outside Telegram', () => {
    expect(resolveThemeMode(undefined, { prefersDark: true })).toBe('dark')
    expect(resolveThemeMode(null, { prefersDark: false })).toBe('light')
    expect(resolveThemeMode(undefined)).toBe('light')
  })

  it('ignores a background that is not a hex colour', () => {
    expect(resolveThemeMode({ background: 'rgb(0 0 0)' }, { prefersDark: false })).toBe('light')
  })
})

describe('resolveTelegramTheme', () => {
  it('maps Telegram themeParams onto the palette', () => {
    const theme = resolveTelegramTheme(
      {
        background: '#17212b',
        text: '#f5f5f5',
        button: '#5288c1',
        buttonText: '#ffffff',
        link: '#6ab3f3',
        hint: '#708499',
      },
      { isDark: true },
    )

    expect(theme.mode).toBe('dark')
    expect(theme.background).toBe('#17212b')
    expect(theme.text).toBe('#f5f5f5')
    expect(theme.button).toBe('#5288c1')
    expect(theme.link).toBe('#6ab3f3')
  })

  it('fills missing keys from the default palette for the mode', () => {
    const dark = resolveTelegramTheme({ background: '#000000' }, { isDark: true })
    const light = resolveTelegramTheme({}, { isDark: false })

    expect(dark.sectionSeparator).toBe(DEFAULT_DARK_THEME.sectionSeparator)
    expect(light.sectionSeparator).toBe(DEFAULT_LIGHT_THEME.sectionSeparator)
    expect(dark.background).toBe('#000000')
  })

  it('replaces blank values with the default', () => {
    const theme = resolveTelegramTheme({ text: '   ' }, { isDark: false })
    expect(theme.text).toBe(DEFAULT_LIGHT_THEME.text)
  })

  it('uses the system preference when nothing else is known', () => {
    expect(resolveTelegramTheme(undefined, { prefersDark: true }).mode).toBe('dark')
    expect(resolveTelegramTheme(undefined).mode).toBe('light')
  })
})

describe('themeClassName', () => {
  it('adds the dark class only for dark mode', () => {
    expect(themeClassName(DEFAULT_DARK_THEME)).toBe('tg-theme tg-theme--dark dark')
    expect(themeClassName(DEFAULT_LIGHT_THEME)).toBe('tg-theme tg-theme--light')
  })
})

describe('themeCssVariables', () => {
  it('publishes every palette key as a --tg-theme-* variable', () => {
    const variables = themeCssVariables(DEFAULT_LIGHT_THEME)

    expect(variables['--tg-theme-bg-color']).toBe(DEFAULT_LIGHT_THEME.background)
    expect(variables['--tg-theme-text-color']).toBe(DEFAULT_LIGHT_THEME.text)
    expect(Object.keys(variables).sort()).toEqual(Object.values(THEME_CSS_VARIABLES).sort())
  })
})

describe('applyTelegramTheme', () => {
  it('writes the mode to the dataset and class list', () => {
    applyTelegramTheme(DEFAULT_DARK_THEME)

    const root = document.documentElement
    expect(root.dataset.tgTheme).toBe('dark')
    expect(root.dataset.theme).toBe('dark')
    expect(root.classList.contains('tg-theme')).toBe(true)
    expect(root.classList.contains('tg-theme--dark')).toBe(true)
    expect(root.classList.contains('dark')).toBe(true)

    applyTelegramTheme(DEFAULT_LIGHT_THEME)
    expect(root.dataset.tgTheme).toBe('light')
    expect(root.classList.contains('tg-theme--light')).toBe(true)
    // The dark classes are removed, not just overridden.
    expect(root.classList.contains('tg-theme--dark')).toBe(false)
    expect(root.classList.contains('dark')).toBe(false)
  })

  it('matches the class list themeClassName advertises', () => {
    applyTelegramTheme(DEFAULT_DARK_THEME)

    for (const className of themeClassName(DEFAULT_DARK_THEME).split(' ')) {
      expect(document.documentElement.classList.contains(className)).toBe(true)
    }
  })

  it('sets the CSS variables on the root element', () => {
    applyTelegramTheme(DEFAULT_LIGHT_THEME)

    expect(document.documentElement.style.getPropertyValue('--tg-theme-bg-color')).toBe(
      DEFAULT_LIGHT_THEME.background,
    )
  })

  it('is a no-op when there is no document', () => {
    expect(() => applyTelegramTheme(DEFAULT_LIGHT_THEME, undefined)).not.toThrow()
  })
})

describe('colour helpers', () => {
  it('computes relative luminance for short and long hex', () => {
    expect(hexLuminance('#fff')).toBeCloseTo(1, 3)
    expect(hexLuminance('#000000')).toBeCloseTo(0, 3)
    expect(hexLuminance('not-a-colour')).toBeNull()
  })

  it('flags dark colours', () => {
    expect(isDarkHex('#111827')).toBe(true)
    expect(isDarkHex('#f9fafb')).toBe(false)
    expect(isDarkHex('nope')).toBe(false)
  })
})

describe('prefersDarkColorScheme', () => {
  it('reads matchMedia', () => {
    const win = {
      matchMedia: () => ({ matches: true }),
    } as unknown as Window

    expect(prefersDarkColorScheme(win)).toBe(true)
  })

  it('defaults to light when matchMedia is unavailable or throws', () => {
    expect(prefersDarkColorScheme(undefined)).toBe(false)
    expect(prefersDarkColorScheme({} as unknown as Window)).toBe(false)
    expect(
      prefersDarkColorScheme({
        matchMedia: () => {
          throw new Error('unsupported')
        },
      } as unknown as Window),
    ).toBe(false)
  })
})
