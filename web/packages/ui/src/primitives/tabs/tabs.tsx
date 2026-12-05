import { Tabs as BaseTabs } from '@base-ui/react/tabs'
import type * as React from 'react'

import { cn } from '../../lib/cn'

/** One tab and its panel. */
export interface TabItem {
  value: string
  label: React.ReactNode
  content: React.ReactNode
  disabled?: boolean
}

/** Props for {@link Tabs}. */
export interface TabsProps {
  /** Tabs in display order. */
  items: readonly TabItem[]
  /** Controlled active value. */
  value?: string
  /** Uncontrolled initial value. */
  defaultValue?: string
  /** Called with the next active value. */
  onValueChange?: (value: string) => void
  /** Layout direction. Defaults to `horizontal`. */
  orientation?: 'horizontal' | 'vertical'
  /** Keep inactive panels mounted (useful for preserving form state). */
  keepMounted?: boolean
  className?: string
}

/**
 * Tabbed navigation.
 *
 * Composes Base UI's `Tabs` parts. Keyboard navigation (arrows, Home/End) and
 * `aria-selected` come from Base UI; the active tab is styled with
 * `data-[active]` and the panel with `data-[hidden]`.
 */
export function Tabs({
  items,
  value,
  defaultValue,
  onValueChange,
  orientation = 'horizontal',
  keepMounted = false,
  className,
}: TabsProps) {
  return (
    <BaseTabs.Root
      value={value}
      defaultValue={defaultValue ?? items[0]?.value}
      onValueChange={(next) => onValueChange?.(String(next))}
      orientation={orientation}
      className={cn(
        'flex flex-col gap-3',
        orientation === 'vertical' && 'flex-row items-start',
        className,
      )}
    >
      <BaseTabs.List
        className={cn(
          'inline-flex gap-1 rounded-lg bg-surface-muted p-1',
          orientation === 'vertical' && 'flex-col',
        )}
      >
        {items.map((item) => (
          <BaseTabs.Tab
            key={item.value}
            value={item.value}
            disabled={item.disabled}
            className={cn(
              'inline-flex min-h-11 select-none items-center justify-center rounded-md px-3 text-base',
              'text-foreground-muted transition-colors',
              'hover:text-foreground',
              'data-[active]:bg-surface-raised data-[active]:font-medium data-[active]:text-foreground data-[active]:shadow-sm',
              'data-[disabled]:cursor-not-allowed data-[disabled]:opacity-60',
              'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600',
            )}
          >
            {item.label}
          </BaseTabs.Tab>
        ))}
      </BaseTabs.List>

      {items.map((item) => (
        <BaseTabs.Panel
          key={item.value}
          value={item.value}
          keepMounted={keepMounted}
          className="flex-1 text-base text-foreground data-[hidden]:hidden"
        >
          {item.content}
        </BaseTabs.Panel>
      ))}
    </BaseTabs.Root>
  )
}
