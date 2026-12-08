'use client';

import { ToastProvider } from '@scholarbot/ui';
import type { ReactNode } from 'react';

/**
 * Toast provider.
 *
 * Mounted once above the authenticated shell so any dialog or action can call
 * `useToast()` from `@scholarbot/ui`. The wrapper exists so the app has a single
 * place to configure toast placement/timeouts instead of importing the provider
 * in every layout, and so `providers/` stays the only module that composes
 * third-party client providers.
 */
export interface AppToastProviderProps {
  children: ReactNode;
}

export function AppToastProvider({ children }: AppToastProviderProps) {
  return <ToastProvider>{children}</ToastProvider>;
}
