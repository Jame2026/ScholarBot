import type * as React from 'react'

import { cn } from '../../lib/cn'

/** Props for {@link Card}. */
export interface CardProps extends Omit<React.ComponentProps<'div'>, 'title'> {
  /** Optional heading rendered above the body. */
  title?: React.ReactNode
  /** Optional supporting copy under the title. */
  description?: React.ReactNode
  /** Optional action row rendered at the bottom. */
  footer?: React.ReactNode
  /** Body content. */
  children?: React.ReactNode
  /** Remove the default body padding (for full-bleed media or tables). */
  flush?: boolean
}

/**
 * Surface container for grouped content.
 *
 * Renders semantic `<section>` content with an optional heading/description and
 * a footer slot. Interactive cards should wrap their whole body in a link or
 * button rather than nesting many separate targets.
 */
export function Card({
  title,
  description,
  footer,
  children,
  flush = false,
  className,
  ...rest
}: CardProps) {
  return (
    <div
      {...rest}
      className={cn(
        'overflow-hidden rounded-xl border border-border bg-surface-raised shadow-sm',
        className,
      )}
    >
      {title === undefined && description === undefined ? null : (
        <div className={cn('flex flex-col gap-1 px-4 pt-4', flush && 'pb-4')}>
          {title === undefined ? null : (
            <h3 className="text-lg font-semibold leading-[1.6] text-foreground">{title}</h3>
          )}
          {description === undefined ? null : (
            <p className="text-sm text-foreground-muted">{description}</p>
          )}
        </div>
      )}

      {children === undefined ? null : (
        <div
          className={cn(
            !flush && 'px-4 py-3',
            flush && title !== undefined && 'border-t border-border',
          )}
        >
          {children}
        </div>
      )}

      {footer === undefined ? null : (
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border px-4 py-3">
          {footer}
        </div>
      )}
    </div>
  )
}
