import { Accordion as BaseAccordion } from '@base-ui/react/accordion'
import type * as React from 'react'

import { cn } from '../../lib/cn'

/** One collapsible section. */
export interface AccordionItem {
  value: string
  title: React.ReactNode
  content: React.ReactNode
  disabled?: boolean
}

/** Props for {@link Accordion}. */
export interface AccordionProps {
  /** Sections in display order. */
  items: readonly AccordionItem[]
  /** Allow several sections open at once. Defaults to `false`. */
  multiple?: boolean
  /** Controlled list of open item values. */
  value?: string[]
  /** Uncontrolled initially open values. */
  defaultValue?: string[]
  /** Called with the next list of open values. */
  onValueChange?: (value: string[]) => void
  /** Keep closed panels mounted (needed for in-page search). */
  keepMounted?: boolean
  className?: string
}

/**
 * Vertically stacked disclosure sections.
 *
 * Composes Base UI's `Accordion` parts, including `Header`/`Trigger` so the
 * heading level and button semantics stay correct. Open state drives the
 * chevron rotation through `data-[panel-open]`.
 */
export function Accordion({
  items,
  multiple = false,
  value,
  defaultValue,
  onValueChange,
  keepMounted = false,
  className,
}: AccordionProps) {
  return (
    <BaseAccordion.Root
      multiple={multiple}
      value={value}
      defaultValue={defaultValue ?? []}
      onValueChange={(next) => onValueChange?.(next.map(String))}
      keepMounted={keepMounted}
      className={cn('flex flex-col divide-y divide-border', className)}
    >
      {items.map((item) => (
        <BaseAccordion.Item key={item.value} value={item.value} disabled={item.disabled}>
          <BaseAccordion.Header className="m-0">
            <BaseAccordion.Trigger
              className={cn(
                'flex min-h-11 w-full items-center justify-between gap-3 py-3 text-start text-base font-medium',
                'text-foreground transition-colors hover:text-brand-700',
                'data-[disabled]:cursor-not-allowed data-[disabled]:opacity-60',
                'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600',
              )}
            >
              <span>{item.title}</span>
              <svg
                viewBox="0 0 16 16"
                aria-hidden="true"
                className="size-4 shrink-0 fill-none stroke-current stroke-2 transition-transform data-[panel-open]:rotate-180"
              >
                <path d="m4 6 4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </BaseAccordion.Trigger>
          </BaseAccordion.Header>

          <BaseAccordion.Panel
            className={cn(
              'overflow-hidden pb-3 text-base leading-[1.7] text-foreground-muted',
              'data-[starting-style]:h-0 data-[ending-style]:h-0',
            )}
          >
            {item.content}
          </BaseAccordion.Panel>
        </BaseAccordion.Item>
      ))}
    </BaseAccordion.Root>
  )
}
