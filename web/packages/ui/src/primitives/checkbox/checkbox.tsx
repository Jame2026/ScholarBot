import { Checkbox as BaseCheckbox } from '@base-ui/react/checkbox'
import type * as React from 'react'

import { cn } from '../../lib/cn'

/** Props for {@link Checkbox}. */
export interface CheckboxProps extends Omit<React.ComponentProps<'span'>, 'color'> {
  /** Controlled checked state. */
  checked?: boolean
  /** Uncontrolled initial checked state. */
  defaultChecked?: boolean
  /** Called with the next checked state. */
  onCheckedChange?: (checked: boolean) => void
  /** Disable interaction. */
  disabled?: boolean
  /** Show the mixed/indeterminate state. */
  indeterminate?: boolean
  /** Form field name. */
  name?: string
  /** Submitted value when checked. */
  value?: string
  /** Marks the checkbox invalid for assistive tech and styling. */
  invalid?: boolean
  className?: string
}

/**
 * Checkbox with an accessible custom indicator.
 *
 * Composes Base UI's `Checkbox`, which renders a hidden native input beside a
 * focusable `<span>`: it works inside forms and with `Field`, and all visual
 * state comes from `data-*` attributes (`data-checked`, `data-indeterminate`,
 * `data-disabled`, `data-invalid`) rather than JS class toggling. The hit area is
 * 44px while the visual box is 20px.
 */
export function Checkbox({
  checked,
  defaultChecked,
  onCheckedChange,
  disabled,
  indeterminate = false,
  name,
  value,
  invalid,
  className,
  ...rest
}: CheckboxProps) {
  return (
    <BaseCheckbox.Root
      {...rest}
      checked={checked}
      defaultChecked={defaultChecked}
      onCheckedChange={(next) => onCheckedChange?.(next)}
      disabled={disabled}
      indeterminate={indeterminate}
      name={name}
      value={value}
      aria-invalid={invalid || undefined}
      className={cn(
        'group inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md',
        'data-[disabled]:cursor-not-allowed data-[disabled]:opacity-60',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'flex size-5 items-center justify-center rounded-sm border-2 border-border-strong bg-surface text-white transition-colors',
          'group-data-[checked]:border-brand-600 group-data-[checked]:bg-brand-600',
          'group-data-[indeterminate]:border-brand-600 group-data-[indeterminate]:bg-brand-600',
          'group-data-[invalid]:border-danger-500',
          'group-data-[focused]:outline-2 group-data-[focused]:outline-offset-2 group-data-[focused]:outline-brand-600',
        )}
      >
        {/* Tick: shown when checked and not indeterminate. */}
        <svg
          viewBox="0 0 16 16"
          aria-hidden="true"
          className="hidden size-4 fill-none stroke-current stroke-2 group-data-[checked]:block group-data-[indeterminate]:hidden"
        >
          <path d="M3.5 8.5 6.5 11.5 12.5 4.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        {/* Dash: shown for the mixed state. */}
        <svg
          viewBox="0 0 16 16"
          aria-hidden="true"
          className="hidden size-4 fill-none stroke-current stroke-2 group-data-[indeterminate]:block"
        >
          <path d="M4 8h8" strokeLinecap="round" />
        </svg>
      </span>
    </BaseCheckbox.Root>
  )
}
