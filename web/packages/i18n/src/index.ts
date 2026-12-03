/**
 * `@scholarbot/i18n` — locale metadata and nested message catalogs.
 *
 * The package owns catalogs only; locale routing and request configuration stay
 * in each app (apps wire `next-intl` themselves).
 */

export {
  defaultLocale,
  isLocale,
  localeNames,
  locales,
  resolveLocale,
  type Locale,
} from './locales'
export {
  catalogs,
  getMessage,
  getMessages,
  interpolate,
  type MessageKey,
  type MessageNode,
  type Messages,
} from './messages'
