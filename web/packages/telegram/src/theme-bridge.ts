/**
 * Telegram theme → CSS bridge.
 *
 * Telegram sends `themeParams` as hex colours in the Mini App launch parameters.
 * This module turns them into (a) a `light`/`dark` mode, (b) a CSS class + dataset
 * attributes on `<html>`, and (c) CSS variables the design tokens consume.
 *
 * Outside Telegram (a plain browser, or during SSR) the system
 * `prefers-color-scheme` decides and the default palette is used, so a component
 * never has to branch on "am I in Telegram" just to get a background colour
 * (FRONTEND_ARCHITECTURE.md §8).
 *
 * The resolution functions are pure; only {@link applyTelegramTheme} touches the
 * DOM, which keeps them trivially unit-testable.
 */

import type { TelegramThemeParams } from './sdk'

/** Colour scheme of the resolved theme. */
export type TelegramThemeMode = 'light' | 'dark'

/** A complete palette: Telegram's when provided, otherwise the default for the mode. */
export interface TelegramTheme {
  mode: TelegramThemeMode
  background: string
  secondaryBackground: string
  headerBackground: string
  sectionBackground: string
  sectionSeparator: string
  text: string
  subtitleText: string
  hint: string
  link: string
  button: string
  buttonText: string
  accentText: string
  destructiveText: string
}

/** Default light palette, matching the design tokens in `@scholarbot/ui`. */
export const DEFAULT_LIGHT_THEME: TelegramTheme = {
  mode: 'light',
  background: '#ffffff',
  secondaryBackground: '#f4f5f7',
  headerBackground: '#ffffff',
  sectionBackground: '#ffffff',
  sectionSeparator: '#e5e7eb',
  text: '#111827',
  subtitleText: '#4b5563',
  hint: '#6b7280',
  link: '#2563eb',
  button: '#2563eb',
  buttonText: '#ffffff',
  accentText: '#2563eb',
  destructiveText: '#dc2626',
}

/** Default dark palette, matching the design tokens in `@scholarbot/ui`. */
export const DEFAULT_DARK_THEME: TelegramTheme = {
  mode: 'dark',
  background: '#111827',
  secondaryBackground: '#1f2937',
  headerBackground: '#111827',
  sectionBackground: '#1f2937',
  sectionSeparator: '#374151',
  text: '#f9fafb',
  subtitleText: '#d1d5db',
  hint: '#9ca3af',
  link: '#60a5fa',
  button: '#3b82f6',
  buttonText: '#ffffff',
  accentText: '#60a5fa',
  destructiveText: '#f87171',
}

/** CSS variable each palette key is published as. */
export const THEME_CSS_VARIABLES = {
  background: '--tg-theme-bg-color',
  secondaryBackground: '--tg-theme-secondary-bg-color',
  headerBackground: '--tg-theme-header-bg-color',
  sectionBackground: '--tg-theme-section-bg-color',
  sectionSeparator: '--tg-theme-section-separator-color',
  text: '--tg-theme-text-color',
  subtitleText: '--tg-theme-subtitle-text-color',
  hint: '--tg-theme-hint-color',
  link: '--tg-theme-link-color',
  button: '--tg-theme-button-color',
  buttonText: '--tg-theme-button-text-color',
  accentText: '--tg-theme-accent-text-color',
  destructiveText: '--tg-theme-destructive-text-color',
} as const

/**
 * Decide the colour scheme.
 *
 * Telegram's computed `isDark` wins when the Mini App reported one; otherwise the
 * background colour luminance decides, and only then the system preference.
 */
export function resolveThemeMode(
  themeParams: TelegramThemeParams | null | undefined,
  options: { isDark?: boolean; prefersDark?: boolean } = {},
): TelegramThemeMode {
  if (options.isDark !== undefined) return options.isDark ? 'dark' : 'light'

  const background = themeParams?.background
  if (typeof background === 'string' && /^#[0-9a-f]{3,8}$/i.test(background)) {
    return isDarkHex(background) ? 'dark' : 'light'
  }

  return options.prefersDark ? 'dark' : 'light'
}

/**
 * Map Telegram's palette onto a complete theme, filling missing keys from the
 * default palette for the resolved mode.
 */
export function resolveTelegramTheme(
  themeParams: TelegramThemeParams | null | undefined,
  options: { isDark?: boolean; prefersDark?: boolean } = {},
): TelegramTheme {
  const mode = resolveThemeMode(themeParams, options)
  const fallback = mode === 'dark' ? DEFAULT_DARK_THEME : DEFAULT_LIGHT_THEME

  const pick = (value: string | undefined, key: keyof TelegramTheme): string => {
    if (typeof value !== 'string' || value.trim().length === 0) {
      return fallback[key] as string
    }
    return value
  }

  return {
    mode,
    background: pick(themeParams?.background, 'background'),
    secondaryBackground: pick(themeParams?.secondaryBackground, 'secondaryBackground'),
    headerBackground: pick(themeParams?.headerBackground, 'headerBackground'),
    sectionBackground: pick(themeParams?.sectionBackground, 'sectionBackground'),
    sectionSeparator: pick(themeParams?.sectionSeparator, 'sectionSeparator'),
    text: pick(themeParams?.text, 'text'),
    subtitleText: pick(themeParams?.subtitleText, 'subtitleText'),
    hint: pick(themeParams?.hint, 'hint'),
    link: pick(themeParams?.link, 'link'),
    button: pick(themeParams?.button, 'button'),
    buttonText: pick(themeParams?.buttonText, 'buttonText'),
    accentText: pick(themeParams?.accentText, 'accentText'),
    destructiveText: pick(themeParams?.destructiveText, 'destructiveText'),
  }
}

/** The `class` value applied to `<html>` for a theme. */
export function themeClassName(theme: TelegramTheme): string {
  return theme.mode === 'dark' ? 'tg-theme tg-theme--dark dark' : 'tg-theme tg-theme--light'
}

/** The CSS custom properties for a theme, ready for `style.setProperty`. */
export function themeCssVariables(theme: TelegramTheme): Record<string, string> {
  const variables: Record<string, string> = {}
  for (const [key, variable] of Object.entries(THEME_CSS_VARIABLES)) {
    variables[variable] = theme[key as keyof typeof THEME_CSS_VARIABLES] as string
  }
  return variables
}

/**
 * Apply a theme to a document.
 *
 * Sets the class list (so Tailwind's `dark:` variants and `themeClassName`
 * consumers agree), `data-tg-theme` / `data-theme` (dataset hooks), and the
 * `--tg-theme-*` variables, so both Telegram-themed and app-themed components
 * resolve the same palette. Idempotent, so it is safe to call on every theme
 * change.
 */
export function applyTelegramTheme(
  theme: TelegramTheme,
  doc: Document | undefined = undefined,
): void {
  const target = doc ?? (typeof document === 'undefined' ? undefined : document)
  if (target === undefined) return

  const root = target.documentElement
  const isDark = theme.mode === 'dark'

  root.dataset.tgTheme = theme.mode
  root.dataset.theme = theme.mode
  root.style.colorScheme = theme.mode

  root.classList.add('tg-theme')
  root.classList.toggle('tg-theme--dark', isDark)
  root.classList.toggle('tg-theme--light', !isDark)
  root.classList.toggle('dark', isDark)

  for (const [variable, value] of Object.entries(themeCssVariables(theme))) {
    root.style.setProperty(variable, value)
  }
}

/**
 * Read the OS colour-scheme preference.
 *
 * Returns `false` when `matchMedia` is unavailable (jsdom without a stub, very old
 * webviews), so the light default wins instead of throwing.
 */
export function prefersDarkColorScheme(win: Window | undefined = undefined): boolean {
  const scope = win ?? (typeof window === 'undefined' ? undefined : window)
  if (scope === undefined || typeof scope.matchMedia !== 'function') return false

  try {
    return scope.matchMedia('(prefers-color-scheme: dark)').matches
  } catch {
    return false
  }
}

/** Relative luminance of a `#rgb`/`#rrggbb` colour; `null` for anything else. */
export function hexLuminance(hex: string): number | null {
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim())
  if (match === null) return null

  const digits = match[1] ?? ''
  const expanded =
    digits.length === 3
      ? digits
          .split('')
          .map((digit) => digit + digit)
          .join('')
      : digits

  const channels = [0, 2, 4].map((offset) => {
    const value = Number.parseInt(expanded.slice(offset, offset + 2), 16) / 255
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })

  const [r = 0, g = 0, b = 0] = channels
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** True when a hex colour is dark enough to need the dark palette. */
export function isDarkHex(hex: string): boolean {
  const luminance = hexLuminance(hex)
  // The 0.179 threshold is the WCAG crossover point for black/white text.
  return luminance !== null && luminance < 0.179
}
