'use client';

import { ToastProvider } from '@scholarbot/ui';

import { LocaleProvider } from '@/components/LocaleProvider';
import type { AdminLocale } from '@/lib/messages';

export interface AppProvidersProps {
  locale: AdminLocale;
  children: React.ReactNode;
}

/**
 * Client provider boundary for the admin app.
 *
 * Kept as low in the tree as possible (it wraps the body, not the pages) so
 * pages themselves stay Server Components. `ToastProvider` must be mounted once
 * above every dialog/action that calls `useToast`.
 */
export function AppProviders({ locale, children }: AppProvidersProps) {
  return (
    <LocaleProvider locale={locale}>
      <ToastProvider>{children}</ToastProvider>
    </LocaleProvider>
  );
}
