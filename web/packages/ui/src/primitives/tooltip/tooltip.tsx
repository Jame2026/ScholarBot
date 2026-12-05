import { Tooltip as BaseTooltip } from '@base-ui/react/tooltip'
import type * as React from 'react'

import { cn } from '../../lib/cn'

/** Side of the trigger the tooltip opens on. */
export type TooltipSide = 'top' | 'bottom' | 'left' | 'right'

/** Props for {@link Tooltip}. */
export interface TooltipProps {
  /** Tooltip text or nodes. */
  content: React.ReactNode
  /** Single element the tooltip describes. */
  children: React.ReactElement
  /** Preferred side. Defaults to `top`. */
  side?: TooltipSide
  /** Hover/focus delay in ms. Defaults to `400`. */
  delay?: number
  /** Disable the tooltip (for example while an action is loading). */
  disabled?: boolean
  className?: string
}

/**
 * Contextual tooltip.
 *
 * Composes Base UI's `Tooltip` parts, including its `Provider` so adjacent
 * tooltips open instantly once one is visible. The trigger is wrapped rather
 * than nested, preserving the child's own semantics.
 */
export function Tooltip({
  content,
  children,
  side = 'top',
  delay = 400,
  disabled = false,
  className,
}: TooltipProps) {
  return (
    <BaseTooltip.Provider delay={delay}>
      <BaseTooltip.Root disabled={disabled}>
        <BaseTooltip.Trigger render={children} />
        <BaseTooltip.Portal>
          <BaseTooltip.Positioner side={side} sideOffset={6} className="z-50">
            <BaseTooltip.Popup
              className={cn(
                'sb-overlay-popup max-w-xs rounded-sm bg-foreground px-2.5 py-1.5 text-sm text-surface shadow-md',
                'leading-[1.6] data-[starting-style]:opacity-0 data-[ending-style]:opacity-0',
                className,
              )}
            >
              {content}
            </BaseTooltip.Popup>
          </BaseTooltip.Positioner>
        </BaseTooltip.Portal>
      </BaseTooltip.Root>
    </BaseTooltip.Provider>
  )
}
