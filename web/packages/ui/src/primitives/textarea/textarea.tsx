import type * as React from 'react'

import { cn } from '../../lib/cn'

/** Props for {@link Textarea}. */
export interface TextareaProps extends React.ComponentProps<'textarea'> {
  /** Marks the textarea invalid for assistive tech and styling. */
  invalid?: boolean
  /** Number of visible text rows. Defaults to 4. */
  rows?: number
}

/**
 * Multi-line text input.
 *
 * Native `<textarea>` (Base UI has no textarea primitive) styled to match
 * {@link Input}. `line-height` is 1.7 so Khmer stacked vowels do not clip, and
 * vertical resize is allowed but horizontal resize is disabled to protect the
 * mobile layout.
 */
export function Textarea({ className, invalid, rows = 4, ...rest }: TextareaProps) {
  return (
    <textarea
      {...rest}
      rows={rows}
      aria-invalid={invalid || undefined}
      className={cn(
        'w-full rounded-md border border-border-strong bg-surface px-3 py-2 text-base leading-[1.7]',
        'text-foreground placeholder:text-foreground-muted',
        'resize-y transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600',
        'disabled:cursor-not-allowed disabled:bg-surface-muted disabled:opacity-70',
        invalid && 'border-danger-500',
        className,
      )}
    />
  )
}
