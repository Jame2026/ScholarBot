import { Menu as BaseMenu } from '@base-ui/react/menu'
import type * as React from 'react'

import { cn } from '../../lib/cn'

/** One actionable entry in a {@link Menu}. */
export interface MenuItem {
  label: React.ReactNode
  onSelect?: () => void
  disabled?: boolean
}

/** Props for {@link Menu}. */
export interface MenuProps {
  /** Element that opens the menu. */
  trigger: React.ReactElement
  /** Entries in display order. */
  items: readonly MenuItem[]
  /** Alignment against the trigger. Defaults to `start`. */
  align?: 'start' | 'center' | 'end'
  /** Preferred side. Defaults to `bottom`. */
  side?: 'top' | 'bottom' | 'left' | 'right'
  /** Accessible label for the trigger (required when it is icon-only). */
  triggerLabel?: string
  className?: string
}

/**
 * Dropdown action menu.
 *
 * Composes Base UI's `Menu` parts; roving focus, typeahead, and Escape handling
 * are Base UI's. The trigger is wrapped via `render`, so an `IconButton` or
 * `Button` keeps its own styling.
 */
export function Menu({
  trigger,
  items,
  align = 'start',
  side = 'bottom',
  triggerLabel,
  className,
}: MenuProps) {
  return (
    <BaseMenu.Root>
      <BaseMenu.Trigger render={trigger} aria-label={triggerLabel} />
      <BaseMenu.Portal>
        <BaseMenu.Positioner side={side} align={align} sideOffset={4} className="z-50">
          <BaseMenu.Popup
            className={cn(
              'sb-overlay-popup min-w-44 rounded-md border border-border bg-surface-raised p-1 shadow-lg',
              'data-[starting-style]:opacity-0 data-[ending-style]:opacity-0',
              className,
            )}
          >
            {items.map((item, index) => (
              <BaseMenu.Item
                key={index}
                disabled={item.disabled}
                onClick={item.onSelect}
                className={cn(
                  'flex min-h-11 cursor-pointer select-none items-center rounded-sm px-3 py-2 text-base text-foreground',
                  'outline-none data-[highlighted]:bg-surface-muted',
                  'data-[disabled]:cursor-not-allowed data-[disabled]:opacity-60',
                )}
              >
                {item.label}
              </BaseMenu.Item>
            ))}
          </BaseMenu.Popup>
        </BaseMenu.Positioner>
      </BaseMenu.Portal>
    </BaseMenu.Root>
  )
}
