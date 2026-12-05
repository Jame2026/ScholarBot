'use client'

import { Toast as BaseToast } from '@base-ui/react/toast'
import type * as React from 'react'

import { cn } from '../../lib/cn'
import { IconButton } from '../icon-button'

/** Semantic tone of a toast. */
export type ToastVariant = 'info' | 'success' | 'warning' | 'danger'

/** A single toast to display. */
export interface ToastOptions {
  title?: React.ReactNode
  description?: React.ReactNode
  /** Tone. Defaults to `info`. */
  variant?: ToastVariant
  /** Auto-dismiss delay in ms; `0` keeps it open until dismissed. */
  duration?: number
  /** Priority for screen-reader announcement. */
  priority?: 'low' | 'high'
}

/** Imperative API returned by {@link useToast}. */
export interface ToastApi {
  /** Show a toast and return its id. */
  toast: (options: ToastOptions) => string
  /** Dismiss one toast, or all when no id is given. */
  dismiss: (id?: string) => void
}

/** Props for {@link ToastProvider}. */
export interface ToastProviderProps {
  children: React.ReactNode
  /** Default auto-dismiss delay in ms. Defaults to `5000`. */
  timeout?: number
  /** Maximum concurrently visible toasts. Defaults to `3`. */
  limit?: number
}

const VARIANT_CLASSES: Record<ToastVariant, string> = {
  info: 'border-l-info-500',
  success: 'border-l-success-500',
  warning: 'border-l-warning-500',
  danger: 'border-l-danger-500',
}

const VARIANT_ICONS: Record<ToastVariant, string> = {
  info: 'i',
  success: '✓',
  warning: '!',
  danger: '×',
}

/**
 * Toast viewport and provider.
 *
 * Composes Base UI's `Toast` parts: the provider owns the queue and timing, the
 * viewport renders the stack, and `Toast.Root` exposes `data-type` so each tone
 * is styled declaratively. Mount this once, near the app root.
 */
export function ToastProvider({ children, timeout = 5000, limit = 3 }: ToastProviderProps) {
  return (
    <BaseToast.Provider timeout={timeout} limit={limit}>
      {children}
      <BaseToast.Portal>
        <BaseToast.Viewport className="fixed inset-x-0 bottom-0 z-[60] flex flex-col items-center gap-2 p-4 pb-safe">
          <ToastList />
        </BaseToast.Viewport>
      </BaseToast.Portal>
    </BaseToast.Provider>
  )
}

/** Renders the current toast stack; internal to {@link ToastProvider}. */
function ToastList() {
  const { toasts, close } = BaseToast.useToastManager()

  return (
    <>
      {toasts.map((toast) => {
        const variant = (toast.type ?? 'info') as ToastVariant

        return (
          <BaseToast.Root
            key={toast.id}
            toast={toast}
            className={cn(
              'sb-overlay-popup flex w-full max-w-md items-start gap-3 rounded-md border border-border border-l-4',
              'bg-surface-raised p-3 shadow-lg',
              'data-[starting-style]:translate-y-2 data-[starting-style]:opacity-0',
              'data-[ending-style]:translate-y-2 data-[ending-style]:opacity-0',
              VARIANT_CLASSES[variant] ?? VARIANT_CLASSES.info,
            )}
          >
            <span
              aria-hidden="true"
              className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-surface-muted text-sm font-semibold text-foreground"
            >
              {VARIANT_ICONS[variant] ?? VARIANT_ICONS.info}
            </span>

            <BaseToast.Content className="flex-1">
              {toast.title === undefined ? null : (
                <BaseToast.Title className="text-base font-medium text-foreground">
                  {toast.title}
                </BaseToast.Title>
              )}
              {toast.description === undefined ? null : (
                <BaseToast.Description className="text-sm text-foreground-muted">
                  {toast.description}
                </BaseToast.Description>
              )}
            </BaseToast.Content>

            <BaseToast.Close
              render={
                <IconButton label="បិទ" size="sm" variant="ghost">
                  <svg viewBox="0 0 16 16" className="size-4 fill-none stroke-current stroke-2">
                    <path d="m4 4 8 8M12 4l-8 8" strokeLinecap="round" />
                  </svg>
                </IconButton>
              }
              onClick={() => close(toast.id)}
            />
          </BaseToast.Root>
        )
      })}
    </>
  )
}

/**
 * Imperative toast API.
 *
 * ```tsx
 * const { toast } = useToast()
 * toast({ title: 'បានរក្សាទុក', variant: 'success' })
 * ```
 */
export function useToast(): ToastApi {
  const manager = BaseToast.useToastManager()

  return {
    toast: (options) =>
      manager.add({
        title: options.title,
        description: options.description,
        type: options.variant ?? 'info',
        ...(options.duration === undefined ? {} : { timeout: options.duration }),
        ...(options.priority === undefined ? {} : { priority: options.priority }),
      }),
    dismiss: (id) => manager.close(id),
  }
}
