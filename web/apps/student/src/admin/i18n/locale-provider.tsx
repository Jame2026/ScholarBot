'use client';

import { createContext, useContext, useMemo, type ReactNode } from 'react';

import {
  adminDefaultLocale,
  createTranslator,
  type AdminLocale,
  type Translate,
} from '@admin/i18n/messages';

/**
 * Client-side locale context.
 *
 * Server Components translate through `getTranslator()`; interactive islands
 * (dialogs, filters, tables) read the locale from this provider so they never
 * need it threaded through every prop. A client component rendering under this
 * provider is guaranteed a translator, so `useTranslate()` has no `undefined`
 * branch.
 *
 * The provider lives in `i18n/` rather than `providers/` because it is the client
 * half of the i18n request context, not an app-wide service.
 */

interface LocaleContextValue {
  locale: AdminLocale;
  t: Translate;
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

export interface LocaleProviderProps {
  locale: AdminLocale;
  children: ReactNode;
}

export function LocaleProvider({ locale, children }: LocaleProviderProps) {
  const value = useMemo<LocaleContextValue>(
    () => ({ locale, t: createTranslator(locale) }),
    [locale],
  );
  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale(): AdminLocale {
  return useContext(LocaleContext)?.locale ?? adminDefaultLocale;
}

export function useTranslate(): Translate {
  const context = useContext(LocaleContext);
  const locale = context?.locale ?? adminDefaultLocale;
  return useMemo(() => context?.t ?? createTranslator(locale), [context, locale]);
}
