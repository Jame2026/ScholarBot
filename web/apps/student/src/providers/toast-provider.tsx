'use client'

import { ToastProvider as UiToastProvider } from '@scholarbot/ui'

export interface Props {
  readonly children: React.ReactNode
}

/**
 * Toast provider.
 *
 * `@scholarbot/ui` owns the toast implementation (Base UI + tokens + a11y); this app
 * provider exists so the provider stack is assembled in one place
 * (`providers/`) rather than inline in the root layout, and so a future
 * app-level concern (analytics on toast, Khmer duration defaults) has an obvious
 * home.
 */
export function ToastProvider({ children }: Props) {
  return <UiToastProvider>{children}</UiToastProvider>
}
