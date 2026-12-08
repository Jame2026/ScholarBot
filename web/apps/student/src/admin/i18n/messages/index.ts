import { en } from '@admin/i18n/messages/en';
import { km, type KmCatalog } from '@admin/i18n/messages/km';
import {
  interpolate,
  lookupMessage,
  type CatalogShape,
  type MessagePaths,
  type MessageValues,
} from '@admin/i18n/messages/types';
import { ADMIN_LOCALES, adminDefaultLocale, type AdminLocale } from '@admin/i18n/routing';

/**
 * Admin message catalogs.
 *
 * The back office keeps its own catalog because its vocabulary (audit-log
 * confirmations, billing internals, ingestion counters) is staff-only and does
 * not belong in the student app's bundle. Keys follow `feature.area.element` in
 * lower camelCase segments like the shared catalogs, so moving them into
 * `@scholarbot/i18n` later is a copy/paste plus a delete.
 */
export const adminCatalogs: Readonly<Record<AdminLocale, AdminCatalogValue>> = { km, en };

type AdminCatalogValue = CatalogShape<KmCatalog>;

/**
 * Compile-time parity guarantee: `en` must have exactly the key shape of `km`.
 * Missing or extra translations fail `tsc`, not a manual review.
 */
export type AdminCatalog = CatalogShape<KmCatalog>;

export const enCatalog: AdminCatalog = en;
export const kmCatalog: AdminCatalog = km;

export type AdminMessageKey = MessagePaths<KmCatalog>;

export const adminLocales: readonly AdminLocale[] = ADMIN_LOCALES;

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

export type { MessageValues, AdminCatalog as Catalog, MessagePaths, CatalogShape };
export type { AdminLocale };
export { adminDefaultLocale };
