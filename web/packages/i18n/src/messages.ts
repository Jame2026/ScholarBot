/**
 * Message catalogs and the `MessageKey` dot-path type.
 *
 * Catalogs are nested JSON objects (`catalogs.km.lessons.reader.title`), while
 * `MessageKey` is a recursive dot-path union (`'lessons.reader.title'`) derived
 * from the Khmer catalog, which is the source of truth for key shape.
 *
 * The catalog is split into one file per feature area
 * (`messages/<locale>/<feature>.json`) so a copy change touches one small diff
 * instead of a 1 500-line file. Each file owns **disjoint top-level sections**, and
 * {@link buildCatalog} deep-merges them back into the single nested object
 * `next-intl` receives — key paths and values are unchanged
 * (FRONTEND_ARCHITECTURE.md §3, §7).
 *
 * Section ownership:
 *
 * | Section                            | File          |
 * | ---------------------------------- | ------------- |
 * | `common`, `nav`, `auth`, `profile`, `marketing`, `legal`, `miniapp` | `common.json` |
 * | `lessons`                          | `lessons.json` |
 * | `tutor`                            | `tutor.json`  |
 * | `subscription`                     | `billing.json` |
 * | `checkout`                         | `checkout.json` |
 * | `admin`                            | `admin.json`  |
 * | `errors`                           | `errors.json` |
 */

import enAdmin from './messages/en/admin.json'
import enBilling from './messages/en/billing.json'
import enCheckout from './messages/en/checkout.json'
import enCommon from './messages/en/common.json'
import enErrors from './messages/en/errors.json'
import enLessons from './messages/en/lessons.json'
import enTutor from './messages/en/tutor.json'
import kmAdmin from './messages/km/admin.json'
import kmBilling from './messages/km/billing.json'
import kmCheckout from './messages/km/checkout.json'
import kmCommon from './messages/km/common.json'
import kmErrors from './messages/km/errors.json'
import kmLessons from './messages/km/lessons.json'
import kmTutor from './messages/km/tutor.json'
import { defaultLocale, type Locale } from './locales'

/** A nested catalog value: either a leaf string or a branch of the catalog. */
export type MessageNode = string | { readonly [key: string]: MessageNode }

/** The seven catalog files that make up one locale. */
interface CatalogFiles<Common extends object, Lessons, Tutor, Billing, Checkout, Admin, Errors> {
  common: Common
  lessons: Lessons
  tutor: Tutor
  billing: Billing
  checkout: Checkout
  admin: Admin
  errors: Errors
}

/**
 * The catalog shape produced by {@link buildCatalog}, in the section order the
 * monolithic catalogs used, so anything that snapshots the object (tests, message
 * extraction tooling) sees the same order as before the split.
 */
type MergedCatalog<Common, Lessons, Tutor, Billing, Checkout, Admin, Errors> = Common extends {
  common: infer CommonSection
  nav: infer Nav
  auth: infer Auth
  profile: infer Profile
  marketing: infer Marketing
  legal: infer Legal
  miniapp: infer MiniApp
}
  ? {
      common: CommonSection
      nav: Nav
      auth: Auth
      lessons: Lessons
      tutor: Tutor
      subscription: Billing
      checkout: Checkout
      profile: Profile
      marketing: Marketing
      legal: Legal
      errors: Errors
      miniapp: MiniApp
      admin: Admin
    }
  : never

/** The full catalog shape every locale must provide. */
export type Messages = MergedCatalog<
  typeof kmCommon,
  typeof kmLessons,
  typeof kmTutor,
  typeof kmBilling,
  typeof kmCheckout,
  typeof kmAdmin,
  typeof kmErrors
>

/**
 * True for plain JSON objects (a catalog branch) as opposed to arrays and null.
 *
 * `Array.isArray` matters: a future catalog value could be a list (for example a
 * carousel of tips), and deep-merging two arrays index-by-index would silently
 * produce a wrong catalog.
 */
function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * Deep-merge `source` into `target`, returning the mutated target.
 *
 * Later sources win for leaf values; nested branches are merged so two files can
 * contribute to the same section without clobbering each other. Inputs are not
 * mutated, which keeps the imported JSON modules reusable.
 */
export function deepMergeMessages(
  target: Record<string, unknown>,
  source: Record<string, unknown>,
): Record<string, unknown> {
  for (const [key, value] of Object.entries(source)) {
    const current = target[key]

    if (isPlainObject(current) && isPlainObject(value)) {
      deepMergeMessages(current, value)
      continue
    }

    target[key] = isPlainObject(value) ? deepMergeMessages({}, value) : value
  }

  return target
}

/**
 * Deep-merge the seven per-feature files for one locale into the nested catalog.
 *
 * The merge order is the section order of the original catalogs, so the resulting
 * object serializes identically. Sections are disjoint by construction, but the
 * merge is deep so a future file that adds a key to an existing section still
 * composes instead of replacing it.
 */
function buildCatalog<Common extends object, Lessons, Tutor, Billing, Checkout, Admin, Errors>(
  files: CatalogFiles<Common, Lessons, Tutor, Billing, Checkout, Admin, Errors>,
): MergedCatalog<Common, Lessons, Tutor, Billing, Checkout, Admin, Errors> {
  const { common } = files

  const merged: Record<string, unknown> = {}

  // The cross-cutting sections live together in `common.json`, but are merged in
  // their original positions so the serialized catalog keeps its old order.
  const commonSections = common as unknown as Record<string, unknown>
  deepMergeMessages(merged, {
    common: commonSections.common,
    nav: commonSections.nav,
    auth: commonSections.auth,
  })
  deepMergeMessages(merged, {
    lessons: files.lessons,
    tutor: files.tutor,
    subscription: files.billing,
    checkout: files.checkout,
  })
  deepMergeMessages(merged, {
    profile: commonSections.profile,
    marketing: commonSections.marketing,
    legal: commonSections.legal,
    errors: files.errors,
    miniapp: commonSections.miniapp,
    admin: files.admin,
  })

  return merged as unknown as MergedCatalog<
    Common,
    Lessons,
    Tutor,
    Billing,
    Checkout,
    Admin,
    Errors
  >
}

const km = buildCatalog({
  common: kmCommon,
  lessons: kmLessons,
  tutor: kmTutor,
  billing: kmBilling,
  checkout: kmCheckout,
  admin: kmAdmin,
  errors: kmErrors,
})

const en = buildCatalog({
  common: enCommon,
  lessons: enLessons,
  tutor: enTutor,
  billing: enBilling,
  checkout: enCheckout,
  admin: enAdmin,
  errors: enErrors,
})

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
