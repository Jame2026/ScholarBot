import { Dialog as BaseDialog } from '@base-ui/react/dialog'
import type * as React from 'react'

import { cn } from '../../lib/cn'

/** Maximum width of the dialog popup. */
export type DialogSize = 'sm' | 'md' | 'lg'

/** Props for {@link Dialog}. */
export interface DialogProps {
  /** Controlled open state. */
  open?: boolean
  /** Uncontrolled initial open state. */
  defaultOpen?: boolean
  /** Called when the dialog opens or closes. */
  onOpenChange?: (open: boolean) => void
  /** Optional trigger element; omit for a fully controlled dialog. */
  trigger?: React.ReactElement
  /** Accessible title (rendered as the heading and used by `aria-labelledby`). */
  title?: React.ReactNode
  /** Optional supporting copy under the title. */
  description?: React.ReactNode
  /** Dialog body. */
  children?: React.ReactNode
  /** Action row rendered at the bottom (usually buttons). */
  footer?: React.ReactNode
  /** Accessible label for the close button. */
  closeLabel?: string
  /** Popup width. Defaults to `md`. */
  size?: DialogSize
  /** Whether the dialog traps focus and locks page scroll. Defaults to `true`. */
  modal?: boolean
  /** Prevent closing on outside press (use for required decisions). */
  disablePointerDismissal?: boolean
  className?: string
}

const SIZE_CLASSES: Record<DialogSize, string> = {
  sm: 'max-w-sm',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
}

/**
 * Modal dialog.
 *
 * Composes the Base UI `Dialog` parts. Focus trapping, Escape handling, and
 * `aria-modal` semantics come from Base UI; opening/closing animation is driven
 * by `data-[starting-style]` / `data-[ending-style]` on the backdrop and popup.
 * A close button and the footer's action slot make the touch flow explicit.
 */
export function Dialog({
  open,
  defaultOpen,
  onOpenChange,
  trigger,
  title,
  description,
  children,
  footer,
  closeLabel = 'បិទ',
  size = 'md',
  modal = true,
  disablePointerDismissal = false,
  className,
}: DialogProps) {
  return (
    <BaseDialog.Root
      open={open}
      defaultOpen={defaultOpen}
      onOpenChange={onOpenChange ? (next) => onOpenChange(next) : undefined}
      modal={modal}
      disablePointerDismissal={disablePointerDismissal}
    >
      {trigger === undefined ? null : <BaseDialog.Trigger render={trigger} />}

      <BaseDialog.Portal>
        <BaseDialog.Backdrop
          className={cn(
            'fixed inset-0 z-40 bg-black/45 transition-opacity',
            'data-[starting-style]:opacity-0 data-[ending-style]:opacity-0',
          )}
        />
        <BaseDialog.Popup
          className={cn(
            'sb-overlay-popup fixed start-1/2 top-1/2 z-50 w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2',
            'rounded-xl border border-border bg-surface-raised p-5 shadow-xl',
            'max-h-[calc(var(--app-height)-4rem)] overflow-y-auto',
            'data-[starting-style]:scale-95 data-[starting-style]:opacity-0',
            'data-[ending-style]:scale-95 data-[ending-style]:opacity-0',
            SIZE_CLASSES[size],
            className,
          )}
        >
          <div className="flex flex-col gap-1.5 pe-8">
            {title === undefined ? null : (
              <BaseDialog.Title className="text-lg font-semibold text-foreground">
                {title}
              </BaseDialog.Title>
            )}
            {description === undefined ? null : (
              <BaseDialog.Description className="text-base text-foreground-muted">
                {description}
              </BaseDialog.Description>
            )}
          </div>

          {children === undefined ? null : <div className="mt-4">{children}</div>}

          <BaseDialog.Close
            aria-label={closeLabel}
            className={cn(
              'absolute end-3 top-3 inline-flex size-11 items-center justify-center rounded-md',
              'text-foreground-muted transition-colors hover:bg-surface-muted hover:text-foreground',
              'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600',
            )}
          >
            <svg
              viewBox="0 0 16 16"
              aria-hidden="true"
              className="size-4 fill-none stroke-current stroke-2"
            >
              <path d="m4 4 8 8M12 4l-8 8" strokeLinecap="round" />
            </svg>
          </BaseDialog.Close>

          {footer === undefined ? null : (
            <div className="mt-5 flex flex-wrap items-center justify-end gap-2">{footer}</div>
          )}
        </BaseDialog.Popup>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  )
}
