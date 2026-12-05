import { Input as BaseInput } from '@base-ui/react/input'
import type * as React from 'react'

import { cn } from '../../lib/cn'

/** Props for {@link Input}. */
export interface InputProps extends React.ComponentProps<'input'> {
  /** Marks the input invalid for assistive tech and styling. */
  invalid?: boolean
  /** Element rendered inside the field at the start (e.g. a currency symbol). */
  startIcon?: React.ReactNode
  /** Element rendered inside the field at the end (e.g. a unit). */
  endIcon?: React.ReactNode
}

/**
 * Single-line text input.
 *
 * Composes Base UI's `Input` so it participates in `Field` validation state
 * (`data-invalid`, `data-disabled`, `data-filled`). Always 44px tall in `md`
 * density so it is comfortable on low-end Android touch screens.
 */
export function Input({ className, invalid, startIcon, endIcon, ...rest }: InputProps) {
  const input = (
    <BaseInput
      {...rest}
      aria-invalid={invalid || undefined}
      className={cn(
        'min-h-11 w-full rounded-md border border-border-strong bg-surface px-3 py-2 text-base',
        'text-foreground placeholder:text-foreground-muted',
        'transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600',
        'data-[disabled]:cursor-not-allowed data-[disabled]:bg-surface-muted data-[disabled]:opacity-70',
        'data-[invalid]:border-danger-500',
        startIcon !== undefined && 'ps-10',
        endIcon !== undefined && 'pe-10',
        className,
      )}
    />
  )

  if (startIcon === undefined && endIcon === undefined) return input

  return (
    <span className="relative inline-flex w-full items-center">
      {startIcon === undefined ? null : (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute start-3 inline-flex items-center text-foreground-muted"
        >
          {startIcon}
        </span>
      )}
      {input}
      {endIcon === undefined ? null : (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute end-3 inline-flex items-center text-foreground-muted"
        >
          {endIcon}
        </span>
      )}
    </span>
  )
}
