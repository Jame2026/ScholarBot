import { Popover as BasePopover } from '@base-ui/react/popover'
import type * as React from 'react'

import { cn } from '../../lib/cn'

/** Side of the trigger the popover opens on. */
export type PopoverSide = 'top' | 'bottom' | 'left' | 'right'

/** Alignment along the chosen side. */
export type PopoverAlign = 'start' | 'center' | 'end'

/** Props for {@link Popover}. */
export interface PopoverProps {
  /** Element that toggles the popover. */
  trigger: React.ReactElement
  /** Popover content. */
  children: React.ReactNode
  /** Controlled open state. */
  open?: boolean
  /** Uncontrolled initial open state. */
  defaultOpen?: boolean
  /** Called when the popover opens or closes. */
  onOpenChange?: (open: boolean) => void
  /** Preferred side. Defaults to `bottom`. */
  side?: PopoverSide
  /** Alignment along the side. Defaults to `start`. */
  align?: PopoverAlign
  /** Distance from the trigger in px. Defaults to `4`. */
  sideOffset?: number
  /** Whether the popover is modal (locks scroll and traps focus). */
  modal?: boolean
  /** Accessible label for the close affordance when `modal` is set. */
  closeLabel?: string
  className?: string
}

/**
 * Anchored popover.
 *
 * Composes the Base UI `Popover` parts; positioning is handled by Base UI's
 * floating-ui integration. Enter/exit goes through `data-[starting-style]` and
 * `data-[ending-style]` so it works with CSS only.
 */
export function Popover({
  trigger,
  children,
  open,
  defaultOpen,
  onOpenChange,
  side = 'bottom',
  align = 'start',
  sideOffset = 4,
  modal = false,
  closeLabel = 'បិទ',
  className,
}: PopoverProps) {
  return (
    <BasePopover.Root
      open={open}
      defaultOpen={defaultOpen}
      onOpenChange={onOpenChange ? (next) => onOpenChange(next) : undefined}
      modal={modal}
    >
      <BasePopover.Trigger render={trigger} />

      <BasePopover.Portal>
        <BasePopover.Positioner side={side} align={align} sideOffset={sideOffset} className="z-50">
          <BasePopover.Popup
            className={cn(
              'sb-overlay-popup max-w-sm rounded-lg border border-border bg-surface-raised p-4 text-base shadow-lg',
              'data-[starting-style]:opacity-0 data-[ending-style]:opacity-0',
              className,
            )}
          >
            {modal ? (
              <BasePopover.Close
                aria-label={closeLabel}
                className="absolute end-2 top-2 inline-flex size-9 items-center justify-center rounded-sm text-foreground-muted hover:bg-surface-muted"
              >
                <svg
                  viewBox="0 0 16 16"
                  aria-hidden="true"
                  className="size-3.5 fill-none stroke-current stroke-2"
                >
                  <path d="m4 4 8 8M12 4l-8 8" strokeLinecap="round" />
                </svg>
              </BasePopover.Close>
            ) : null}
            {children}
          </BasePopover.Popup>
        </BasePopover.Positioner>
      </BasePopover.Portal>
    </BasePopover.Root>
  )
}
