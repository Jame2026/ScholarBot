/**
 * Message-catalog typing helpers shared by the admin catalogs.
 *
 * The admin app ships its own nested catalog (staff-only back-office vocabulary)
 * and merges it over the shared `@scholarbot/i18n` catalog at lookup time, so a
 * key that exists in both is resolved locally first while shared keys keep
 * working as a fallback.
 */

/** Shape of one catalog: identical nesting, `string` leaves. */
export type CatalogShape<T> = {
  readonly [K in keyof T]: T[K] extends string ? string : CatalogShape<T[K]>
}

/** Dot-path union of every leaf, e.g. `'users.columns.role'`. */
export type MessagePaths<T> = {
  [K in keyof T & string]: T[K] extends string ? K : `${K}.${MessagePaths<T[K]>}`
}[keyof T & string]

export type MessageValues = Record<string, string | number | undefined>

/**
 * Reads a nested catalog by dot path. Returns `undefined` for a missing or
 * non-string node so callers can fall back to the shared catalog and finally to
 * the key itself instead of rendering "undefined".
 */
export function lookupMessage(catalog: unknown, path: string): string | undefined {
  let node: unknown = catalog
  for (const segment of path.split('.')) {
    if (typeof node !== 'object' || node === null) {
      return undefined
    }
    node = (node as Record<string, unknown>)[segment]
  }
  return typeof node === 'string' ? node : undefined
}

/** Replaces `{placeholder}` tokens; unknown placeholders are left visible. */
export function interpolate(template: string, values?: MessageValues): string {
  if (!values) {
    return template
  }
  return template.replace(/\{(\w+)\}/g, (match: string, key: string) => {
    const value = values[key]
    return value === undefined ? match : String(value)
  })
}
