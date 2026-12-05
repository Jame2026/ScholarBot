import type * as React from 'react'

import { cn } from '../../lib/cn'

/** Semantic tone of a badge. */
export type BadgeVariant = 'primary' | 'neutral' | 'success' | 'warning' | 'danger' | 'info'

/** Props for {@link Badge}. */
export interface BadgeProps extends React.ComponentProps<'span'> {
  /** Tone. Defaults to `neutral`. */
  variant?: BadgeVariant
}

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  primary: 'bg-brand-100 text-brand-800',
  neutral: 'bg-surface-muted text-foreground-muted',
  success: 'bg-success-500/15 text-success-600',
  warning: 'bg-warning-500/20 text-warning-600',
  danger: 'bg-danger-500/15 text-danger-600',
  info: 'bg-info-500/15 text-info-500',
}

/**
 * Small status pill.
 *
 * Never the only signal for state — pair it with icon or text (WCAG 1.4.1), and
 * keep labels short so they do not wrap on a 360px screen. No uppercase
 * transform: Khmer has no case and would render inconsistently.
 */
export function Badge({ variant = 'neutral', className, children, ...rest }: BadgeProps) {
  return (
    <span
      {...rest}
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-sm font-medium leading-[1.6]',
        VARIANT_CLASSES[variant],
        className,
      )}
    >
      {children}
    </span>
  )
}
