import { en } from './en';
import { km } from './km';
import { interpolate, lookupMessage, type CatalogShape, type MessagePaths, type MessageValues } from './types';

/**
 * Admin message catalogs.
 *
 * The back office keeps its own catalog because its vocabulary (audit-log
 * confirmations, billing internals, ingestion counters) is staff-only and does
 * not belong in the student app's bundle. Keys follow
 * `feature.area.element` in lower camelCase segments like the shared catalogs,
 * so moving them into `@scholarbot/i18n` later is a copy/paste plus a delete.
 */
export const adminCatalogs = { km, en } as const;

export const adminDefaultLocale = 'km' as const;

/** Compile-time guarantee that `en` has exactly the same keys as `km`. */
export type AdminCatalog = CatalogShape<typeof km>;

export type AdminLocale = keyof typeof adminCatalogs;

export type AdminMessageKey = MessagePaths<typeof km>;

export const adminLocales = Object.keys(adminCatalogs) as AdminLocale[];

export function isAdminLocale(value: unknown): value is AdminLocale {
  return value === 'km' || value === 'en';
}

export function getAdminCatalog(locale: AdminLocale): AdminCatalog {
  return adminCatalogs[locale];
}

/**
 * Translates a dot path. Unknown keys return the key itself (never
 * "undefined") so a missing translation is visible in review but cannot crash a
 * staff screen.
 */
export function translate(
  locale: AdminLocale,
  key: AdminMessageKey | string,
  values?: MessageValues,
): string {
  const template = lookupMessage(adminCatalogs[locale], key);
  if (template === undefined) {
    return key;
  }
  return interpolate(template, values);
}

export type Translate = (key: AdminMessageKey | string, values?: MessageValues) => string;

export function createTranslator(locale: AdminLocale): Translate {
  return (key, values) => translate(locale, key, values);
}

/** `en` is checked against the Khmer catalog's shape at compile time. */
export const catalogParityCheck: AdminCatalog = en;

/** `km` is the canonical shape; this asserts the direction of the parity check. */
export const sourceCatalog: AdminCatalog = km;
