'use client';

import type { ReactNode } from 'react';

import { LocaleProvider } from '@admin/i18n/locale-provider';
import type { AdminLocale } from '@admin/i18n/routing';
import { AppToastProvider } from '@admin/providers/toast-provider';
import { ThemeProvider } from '@admin/providers/theme-provider';

export interface AppProvidersProps {
  locale: AdminLocale;
  children: ReactNode;
}

/**
 * Client provider boundary for the admin app.
 *
 * Mounted as low in the tree as the root layout allows (it wraps `<body>`, not the
 * pages) so routes themselves stay Server Components. Order matters: the locale
 * context must be created before any component that translates, and the toast
 * provider must be above every dialog/action that calls `useToast`.
 *
 * There is deliberately **no query provider**: every admin table is server-
 * rendered with URL-driven pagination (FRONTEND_ARCHITECTURE §9.4), so the app has
 * no client data cache to own — and `@tanstack/react-query` is not a dependency of
 * this app.
 */
export function AppProviders({ locale, children }: AppProvidersProps) {
  return (
    <LocaleProvider locale={locale}>
      <ThemeProvider>
        <AppToastProvider>{children}</AppToastProvider>
      </ThemeProvider>
    </LocaleProvider>
  );
}
