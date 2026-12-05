import type * as React from 'react'

import { cn } from '../../lib/cn'

/** Props for {@link EmptyState}. */
export interface EmptyStateProps {
  /** Short headline, e.g. "មិនមានមេរៀនទេ". */
  title: React.ReactNode
  /** Optional explanation of why the area is empty and what to do. */
  description?: React.ReactNode
  /** Optional call to action (usually a Button or a Link). */
  action?: React.ReactNode
  /** Optional icon or illustration above the title. */
  icon?: React.ReactNode
  className?: string
}

/**
 * Empty placeholder for a list, table, or panel.
 *
 * `role="status"` so assistive tech announces the state when a fetch resolves to
 * nothing. Always pair with an action when the user can do something about it.
 */
export function EmptyState({ title, description, action, icon, className }: EmptyStateProps) {
  return (
    <div
      role="status"
      className={cn(
        'flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border px-6 py-10 text-center',
        className,
      )}
    >
      {icon === undefined ? null : (
        <span aria-hidden="true" className="mb-1 text-foreground-muted">
          {icon}
        </span>
      )}
      <p className="text-base font-medium text-foreground">{title}</p>
      {description === undefined ? null : (
        <p className="max-w-sm text-sm text-foreground-muted">{description}</p>
      )}
      {action === undefined ? null : <div className="mt-2">{action}</div>}
    </div>
  )
}
