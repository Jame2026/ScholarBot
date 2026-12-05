/**
 * `@scholarbot/telegram` — Telegram Mini App integration.
 *
 * The SDK is loaded in the browser only; every surface degrades to a no-op
 * outside Telegram (FRONTEND_ARCHITECTURE.md §8):
 *
 * ```tsx
 * 'use client'
 * const telegram = useTelegram()
 * telegram.mainButton.setText('ចាប់ផ្តើម')
 * telegram.mainButton.show()
 * ```
 */

export {
  detectTelegramEnvironment,
  FALLBACK_VIEWPORT,
  isBrowserRuntime,
  loadTelegramSdk,
  resetTelegramSdkCache,
  type TelegramBackButtonHandle,
  type TelegramBackClickListener,
  type TelegramHapticsHandle,
  type TelegramImpactStyle,
  type TelegramMainButtonHandle,
  type TelegramNotificationType,
  type TelegramSafeAreaInsets,
  type TelegramSdkFacade,
  type TelegramThemeParams,
  type TelegramViewport,
} from './sdk'
export {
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
  type TelegramTheme,
  type TelegramThemeMode,
} from './theme-bridge'
export {
  createFallbackTelegramState,
  createTelegramController,
  NOOP_BACK_BUTTON,
  NOOP_HAPTICS,
  NOOP_MAIN_BUTTON,
  useTelegram,
  useTelegramBackButton,
  useTelegramTheme,
  type TelegramState,
} from './use-telegram'
