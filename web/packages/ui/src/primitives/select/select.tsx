import { Select as BaseSelect } from '@base-ui/react/select'
import type * as React from 'react'

import { cn } from '../../lib/cn'

/** One option in a {@link Select}. */
export interface SelectOption<Value extends string = string> {
  value: Value
  label: React.ReactNode
  disabled?: boolean
}

/** Props for {@link Select}. */
export interface SelectProps<Value extends string = string> {
  /** Options to render; a data array, not children. */
  options: readonly SelectOption<Value>[]
  /** Controlled value. */
  value?: Value | null
  /** Uncontrolled initial value. */
  defaultValue?: Value | null
  /** Called with the next value (`null` when cleared). */
  onValueChange?: (value: Value | null) => void
  /** Text shown when nothing is selected. */
  placeholder?: string
  /** Form field name. */
  name?: string
  /** Id for label association. */
  id?: string
  /** Disable the trigger. */
  disabled?: boolean
  /** Marks the trigger as required. */
  required?: boolean
  /** Marks the trigger invalid for assistive tech and styling. */
  invalid?: boolean
  className?: string
}

/**
 * Single-select dropdown.
 *
 * Composes the Base UI `Select` parts (Root, Trigger, Value, Portal, Positioner,
 * Popup, List, Item, ItemText, ItemIndicator). Styling is entirely attribute
 * driven: the trigger uses `data-[popup-open]`/`data-[disabled]`, items use
 * `data-[highlighted]`/`data-[selected]`/`data-[disabled]`.
 */
export function Select<Value extends string = string>({
  options,
  value,
  defaultValue,
  onValueChange,
  placeholder,
  name,
  id,
  disabled,
  required,
  invalid,
  className,
}: SelectProps<Value>) {
  return (
    <BaseSelect.Root<Value>
      value={value}
      defaultValue={defaultValue}
      onValueChange={(next) => onValueChange?.((next as Value | null) ?? null)}
      name={name}
      id={id}
      disabled={disabled}
      required={required}
      items={options.map((option) => ({ value: option.value, label: option.label }))}
    >
      <BaseSelect.Trigger
        aria-invalid={invalid || undefined}
        className={cn(
          'inline-flex min-h-11 w-full items-center justify-between gap-2 rounded-md border border-border-strong',
          'bg-surface px-3 py-2 text-start text-base text-foreground',
          'transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600',
          'data-[popup-open]:border-brand-600',
          'data-[disabled]:cursor-not-allowed data-[disabled]:bg-surface-muted data-[disabled]:opacity-70',
          'data-[invalid]:border-danger-500',
          className,
        )}
      >
        <BaseSelect.Value
          placeholder={placeholder}
          className="data-[placeholder]:text-foreground-muted"
        />
        <BaseSelect.Icon
          aria-hidden="true"
          className="shrink-0 text-foreground-muted transition-transform data-[popup-open]:rotate-180"
        >
          <svg viewBox="0 0 16 16" className="size-4 fill-none stroke-current stroke-2">
            <path d="m4 6 4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </BaseSelect.Icon>
      </BaseSelect.Trigger>

      <BaseSelect.Portal>
        <BaseSelect.Positioner sideOffset={4} className="z-50">
          <BaseSelect.Popup
            className={cn(
              'sb-overlay-popup max-h-72 min-w-[var(--anchor-width)] overflow-y-auto rounded-md border border-border',
              'bg-surface-raised p-1 shadow-lg',
            )}
          >
            <BaseSelect.List>
              {options.map((option) => (
                <BaseSelect.Item
                  key={option.value}
                  value={option.value}
                  disabled={option.disabled}
                  className={cn(
                    'flex min-h-11 cursor-pointer select-none items-center justify-between gap-2 rounded-sm px-3 py-2 text-base',
                    'outline-none',
                    'data-[highlighted]:bg-surface-muted data-[highlighted]:text-foreground',
                    'data-[selected]:font-medium data-[selected]:text-brand-700',
                    'data-[disabled]:cursor-not-allowed data-[disabled]:opacity-60',
                  )}
                >
                  <BaseSelect.ItemText>{option.label}</BaseSelect.ItemText>
                  <BaseSelect.ItemIndicator className="text-brand-600 data-[selected]:inline-flex">
                    <svg
                      viewBox="0 0 16 16"
                      aria-hidden="true"
                      className="size-4 fill-none stroke-current stroke-2"
                    >
                      <path
                        d="M3.5 8.5 6.5 11.5 12.5 4.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </BaseSelect.ItemIndicator>
                </BaseSelect.Item>
              ))}
            </BaseSelect.List>
          </BaseSelect.Popup>
        </BaseSelect.Positioner>
      </BaseSelect.Portal>
    </BaseSelect.Root>
  )
}
