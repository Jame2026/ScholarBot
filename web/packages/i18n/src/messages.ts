/**
 * Message catalogs and the `MessageKey` dot-path type.
 *
 * Catalogs are nested JSON objects (`catalogs.km.lessons.reader.title`), while
 * `MessageKey` is a recursive dot-path union (`'lessons.reader.title'`) derived
 * from the Khmer catalog, which is the source of truth for key shape.
 */

import en from './messages/en.json'
import km from './messages/km.json'
import { defaultLocale, type Locale } from './locales'

/** The nested Khmer catalog; its shape defines every other catalog. */
export type Messages = typeof km

/** A nested catalog value: either a leaf string or a branch of the catalog. */
export type MessageNode = string | { readonly [key: string]: MessageNode }

/**
 * Every dot-separated leaf path in a catalog, e.g. `'lessons.reader.title'`.
 *
 * Recursive over the nested shape, so keys stay correct when sections are added
 * a level deeper. Only string leaves become keys; branches are walked.
 */
export type MessageKey = {
  [Section in keyof Messages & string]: Messages[Section] extends string
    ? Section
    : `${Section}.${PathOf<Messages[Section]>}`
}[keyof Messages & string]

/** Dot-joined leaf paths beneath a catalog branch. */
type PathOf<Node> = {
  [Key in keyof Node & string]: Node[Key] extends string ? Key : `${Key}.${PathOf<Node[Key]>}`
}[keyof Node & string]

/** All catalogs keyed by locale. Both catalogs must share the same key shape. */
export const catalogs: Record<Locale, Messages> = {
  km,
  en: en as Messages,
}

/**
 * Return the catalog for a locale.
 *
 * Unknown input falls back to {@link defaultLocale} so a bad cookie or URL
 * segment cannot crash a render.
 */
export function getMessages(locale: Locale = defaultLocale): Messages {
  return catalogs[locale] ?? catalogs[defaultLocale]
}

/** Resolve a dot-path key in a catalog, returning `undefined` when absent. */
export function getMessage(messages: Messages, key: MessageKey): string {
  const segments = key.split('.')
  let node: MessageNode = messages

  for (const segment of segments) {
    if (typeof node === 'string') return node
    const next: MessageNode | undefined = node[segment]
    if (next === undefined) return key
    node = next
  }

  return typeof node === 'string' ? node : key
}

/** Replace `{name}` placeholders in a message with the supplied values. */
export function interpolate(
  template: string,
  values: Record<string, string | number> = {},
): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) => {
    const value = values[name]
    return value === undefined ? match : String(value)
  })
}
