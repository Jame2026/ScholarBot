/**
 * Telegram Mini App bridge — client-only.
 *
 * `@telegram-apps/sdk` touches `window` at call time and must never be imported
 * during SSR, so it is loaded with a **dynamic import inside a function** and
 * only from the browser (FRONTEND_ARCHITECTURE.md §8). Everything the rest of the
 * app uses goes through {@link TelegramSdkFacade}, a small hand-written interface:
 *
 * - no SDK exception ever escapes (every call is guarded),
 * - outside Telegram the loader resolves to `null` and components degrade,
 * - tests can build a facade without booting the real bridge.
 */

/** Nested safe-area insets reported by the Mini App viewport. */
export interface TelegramSafeAreaInsets {
  top: number
  right: number
  bottom: number
  left: number
}

/** Theme palette as hex strings; each is optional because older clients omit keys. */
export interface TelegramThemeParams {
  background?: string
  secondaryBackground?: string
  headerBackground?: string
  sectionBackground?: string
  sectionSeparator?: string
  text?: string
  subtitleText?: string
  hint?: string
  link?: string
  button?: string
  buttonText?: string
  accentText?: string
  destructiveText?: string
  /** Raw `themeParams` map, for a CSS variable passthrough. */
  raw?: Readonly<Record<string, string>>
}

/** Viewport snapshot; `stableHeight` is the one to pin layout to. */
export interface TelegramViewport {
  height: number
  width: number
  /** Height once gestures/animations settle — use this for fixed footers. */
  stableHeight: number
  isExpanded: boolean
  safeAreaInsets: TelegramSafeAreaInsets
  contentSafeAreaInsets: TelegramSafeAreaInsets
}

/** Callback invoked when the user taps the Back Button. */
export type TelegramBackClickListener = () => void

/** Main Button control surface. No-ops exist at the controller layer. */
export interface TelegramMainButtonHandle {
  show: () => void
  hide: () => void
  setText: (text: string) => void
  enable: () => void
  disable: () => void
  showProgress: () => void
  hideProgress: () => void
  onClick: (listener: () => void) => () => void
}

/** Back Button control surface. */
export interface TelegramBackButtonHandle {
  show: () => void
  hide: () => void
  onClick: (listener: TelegramBackClickListener) => () => void
}

/** Impact style accepted by Telegram haptics. */
export type TelegramImpactStyle = 'light' | 'medium' | 'heavy' | 'rigid' | 'soft'

/** Notification type accepted by Telegram haptics. */
export type TelegramNotificationType = 'error' | 'success' | 'warning'

/** Haptic feedback surface. */
export interface TelegramHapticsHandle {
  impact: (style?: TelegramImpactStyle) => void
  notification: (type?: TelegramNotificationType) => void
  selection: () => void
}

/**
 * The part of the SDK this package depends on, after projection.
 *
 * Hand-written rather than re-exported so a major SDK upgrade cannot silently
 * widen what the app is coupled to, and so tests can implement it directly.
 */
export interface TelegramSdkFacade {
  /** True only when the Mini App bridge answered */
  isAvailable: boolean
  /** Whether Telegram itself reports a dark palette. */
  isDark: boolean
  themeParams: TelegramThemeParams
  /** BCP-47-ish language code from the Telegram user, e.g. `km`. */
  languageCode: string | null
  /** Client platform, e.g. `ios`, `android`, `tdesktop`. */
  platform: string | null
  viewport: TelegramViewport
  mainButton: TelegramMainButtonHandle
  backButton: TelegramBackButtonHandle
  haptics: TelegramHapticsHandle
  /** Grow the Mini App to the full available height. */
  expand: () => void
  /** Release listeners registered by this facade. */
  destroy: () => void
}

/** True in a browser (client component), false during SSR. */
export function isBrowserRuntime(): boolean {
  return typeof window !== 'undefined' && typeof document !== 'undefined'
}

/**
 * Best-effort synchronous Telegram detection.
 *
 * Cheap enough for a first render: no SDK import, no bridge request. It looks for
 * the Telegram launch parameters the client puts in the URL hash, the legacy
 * `window.Telegram.WebApp` global, or the iOS webview proxy. A false negative only
 * costs one frame of the fallback theme, because {@link loadTelegramSdk} has the
 * authoritative answer.
 */
export function detectTelegramEnvironment(win: Window | undefined = undefined): boolean {
  const scope = win ?? (isBrowserRuntime() ? window : undefined)
  if (scope === undefined) return false

  const globals = scope as unknown as {
    TelegramWebviewProxy?: unknown
    Telegram?: { WebApp?: unknown }
    location?: { hash?: string; search?: string }
  }

  if (globals.TelegramWebviewProxy !== undefined) return true
  if (globals.Telegram?.WebApp !== undefined) return true

  const url = `${globals.location?.hash ?? ''}${globals.location?.search ?? ''}`
  if (/tgWebAppData=|tgWebAppVersion=|tgWebAppPlatform=/.test(url)) return true

  try {
    return scope.sessionStorage.getItem('__telegram__initParams') !== null
  } catch {
    // Storage can throw in a locked-down webview; treat it as "not Telegram".
    return false
  }
}

/** Empty viewport used outside Telegram (and on the server). */
export const FALLBACK_VIEWPORT: TelegramViewport = {
  height: 0,
  width: 0,
  stableHeight: 0,
  isExpanded: false,
  safeAreaInsets: { top: 0, right: 0, bottom: 0, left: 0 },
  contentSafeAreaInsets: { top: 0, right: 0, bottom: 0, left: 0 },
}

/** Invoke a possibly-unavailable SDK function, swallowing its errors. */
function tryCall<T>(fn: () => T, fallback: T): T {
  try {
    return fn()
  } catch {
    return fallback
  }
}

/** Read a signal-style callable (`Computed<T>` in `@telegram-apps/signals`). */
function readSignal<T>(read: (() => T) | undefined, fallback: T): T {
  if (typeof read !== 'function') return fallback
  return tryCall(read, fallback)
}

let cachedFacade: TelegramSdkFacade | null | undefined
let pendingLoad: Promise<TelegramSdkFacade | null> | null = null

/**
 * Load (once) and mount the Telegram SDK, projected into a facade.
 *
 * Resolves to `null` on the server, outside Telegram, or when the SDK throws
 * while mounting — callers then use the fallback branch of
 * {@link createTelegramController}.
 */
export function loadTelegramSdk(): Promise<TelegramSdkFacade | null> {
  if (!isBrowserRuntime()) return Promise.resolve(null)
  if (cachedFacade !== undefined) return Promise.resolve(cachedFacade)
  if (pendingLoad !== null) return pendingLoad

  pendingLoad = import('@telegram-apps/sdk')
    .then((sdk) => {
      // The import always succeeds in a browser; only the bridge knows whether
      // this page is actually a Mini App. Without this gate a plain website would
      // get a facade whose every call silently throws.
      if (!detectTelegramEnvironment() && !isSdkInTelegram(sdk)) {
        cachedFacade = null
        return null
      }

      const facade = createSdkFacade(sdk)
      cachedFacade = facade
      return facade
    })
    .catch(() => {
      cachedFacade = null
      return null
    })
    .finally(() => {
      pendingLoad = null
    })

  return pendingLoad
}

/** Ask the bridge whether this window is a Telegram Mini App. */
function isSdkInTelegram(sdk: typeof import('@telegram-apps/sdk')): boolean {
  return tryCall(() => sdk.isTMA(), false)
}

/** Forget the cached facade (tests, and Mini App re-bootstrap after a reset). */
export function resetTelegramSdkCache(): void {
  cachedFacade = undefined
  pendingLoad = null
}

/**
 * Project the real SDK module into {@link TelegramSdkFacade}.
 *
 * Exported for the loader; it is not part of the package's public surface because
 * it takes the SDK's own module type. Every SDK call is guarded: the bridge throws
 * `FunctionNotAvailableError` outside Telegram or on an old client, and a theme
 * must still render.
 */
function createSdkFacade(sdk: typeof import('@telegram-apps/sdk')): TelegramSdkFacade {
  /** Mount one SDK scope, tolerating unsupported clients. */
  const mountScope = (...mounts: (() => unknown)[]): void => {
    for (const mount of mounts) {
      try {
        mount()
      } catch {
        // An unsupported client simply leaves the scope unmounted.
      }
    }
  }

  mountScope(
    () => sdk.mountThemeParams(),
    () => sdk.mountViewport(),
    () => sdk.mountMainButton(),
    () => sdk.mountBackButton(),
  )

  // Read the launch parameters for the user's language and the platform.
  const launch = tryCall(() => sdk.retrieveLaunchParams(), undefined)
  const user = launch?.tgWebAppData?.user
  const languageCode = typeof user?.language_code === 'string' ? user.language_code : null
  const platform = typeof launch?.tgWebAppPlatform === 'string' ? launch.tgWebAppPlatform : null

  const rawThemeParams: Readonly<Record<string, string>> = tryCall(
    () => (sdk.themeParamsState() ?? {}) as Record<string, string>,
    {},
  )

  const safeArea = readSignal(sdk.viewportSafeAreaInsets, FALLBACK_VIEWPORT.safeAreaInsets)
  const contentSafeArea = readSignal(
    sdk.viewportContentSafeAreaInsets,
    FALLBACK_VIEWPORT.contentSafeAreaInsets,
  )

  /** True when the haptic wrappers report availability. */
  const hapticSupported = tryCall(() => sdk.isHapticFeedbackSupported(), false)

  const facade: TelegramSdkFacade = {
    isAvailable: true,
    isDark: readSignal(sdk.isThemeParamsDark, false),
    languageCode,
    platform,
    themeParams: {
      background: readSignal(sdk.themeParamsBackgroundColor, undefined),
      secondaryBackground: readSignal(sdk.themeParamsSecondaryBackgroundColor, undefined),
      headerBackground: readSignal(sdk.themeParamsHeaderBackgroundColor, undefined),
      sectionBackground: readSignal(sdk.themeParamsSectionBackgroundColor, undefined),
      sectionSeparator: readSignal(sdk.themeParamsSectionSeparatorColor, undefined),
      text: readSignal(sdk.themeParamsTextColor, undefined),
      subtitleText: readSignal(sdk.themeParamsSubtitleTextColor, undefined),
      hint: readSignal(sdk.themeParamsHintColor, undefined),
      link: readSignal(sdk.themeParamsLinkColor, undefined),
      button: readSignal(sdk.themeParamsButtonColor, undefined),
      buttonText: readSignal(sdk.themeParamsButtonTextColor, undefined),
      accentText: readSignal(sdk.themeParamsAccentTextColor, undefined),
      destructiveText: readSignal(sdk.themeParamsDestructiveTextColor, undefined),
      raw: rawThemeParams,
    },
    viewport: {
      height: readSignal(sdk.viewportHeight, 0),
      width: readSignal(sdk.viewportWidth, 0),
      stableHeight: readSignal(sdk.viewportStableHeight, 0),
      isExpanded: readSignal(sdk.isViewportExpanded, false),
      safeAreaInsets: safeArea,
      contentSafeAreaInsets: contentSafeArea,
    },
    mainButton: {
      // SDK 3.x exposes the Main Button through `setParams` only; there are no
      // individual show/hide/enable methods, so each helper maps to a state patch.
      show: () => void tryCall(() => sdk.setMainButtonParams({ isVisible: true }), undefined),
      hide: () => void tryCall(() => sdk.setMainButtonParams({ isVisible: false }), undefined),
      setText: (text) => void tryCall(() => sdk.setMainButtonParams({ text }), undefined),
      enable: () => void tryCall(() => sdk.setMainButtonParams({ isEnabled: true }), undefined),
      disable: () => void tryCall(() => sdk.setMainButtonParams({ isEnabled: false }), undefined),
      showProgress: () =>
        void tryCall(() => sdk.setMainButtonParams({ isLoaderVisible: true }), undefined),
      hideProgress: () =>
        void tryCall(() => sdk.setMainButtonParams({ isLoaderVisible: false }), undefined),
      onClick: (listener) =>
        tryCall(
          () => sdk.onMainButtonClick(listener),
          () => () => {},
        ),
    },
    backButton: {
      show: () => void tryCall(() => sdk.showBackButton(), undefined),
      hide: () => void tryCall(() => sdk.hideBackButton(), undefined),
      onClick: (listener) =>
        tryCall(
          () => sdk.onBackButtonClick(listener),
          () => () => {},
        ),
    },
    haptics: {
      impact: (style = 'light') => {
        if (!hapticSupported) return
        tryCall(() => sdk.hapticFeedbackImpactOccurred(style), undefined)
      },
      notification: (type = 'success') => {
        if (!hapticSupported) return
        tryCall(() => sdk.hapticFeedbackNotificationOccurred(type), undefined)
      },
      selection: () => {
        if (!hapticSupported) return
        tryCall(() => sdk.hapticFeedbackSelectionChanged(), undefined)
      },
    },
    expand: () => void tryCall(() => sdk.expandViewport(), undefined),
    destroy: () => {
      tryCall(() => sdk.unmountMainButton(), undefined)
      tryCall(() => sdk.unmountBackButton(), undefined)
      tryCall(() => sdk.unmountViewport(), undefined)
      tryCall(() => sdk.unmountThemeParams(), undefined)
    },
  }

  return facade
}
