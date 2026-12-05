import { cn } from '../../lib/cn'

/** Shape of a skeleton placeholder. */
export type SkeletonVariant = 'text' | 'rect' | 'circle'

/** Props for {@link Skeleton}. */
export interface SkeletonProps {
  /** Placeholder shape. Defaults to `text`. */
  variant?: SkeletonVariant
  /** For `text`, how many lines to draw. Defaults to `1`. */
  lines?: number
  className?: string
}

const VARIANT_CLASSES: Record<SkeletonVariant, string> = {
  // Line height matches the body line-height so text skeletons align with copy.
  text: 'h-4 w-full rounded-sm',
  rect: 'h-24 w-full rounded-md',
  circle: 'size-10 rounded-full',
}

/**
 * Loading placeholder.
 *
 * `aria-hidden` because it conveys nothing to a screen reader; the surrounding
 * region should announce loading (see {@link Spinner}). The pulse respects
 * `prefers-reduced-motion` via the global rule.
 */
export function Skeleton({ variant = 'text', lines = 1, className }: SkeletonProps) {
  if (variant !== 'text' || lines <= 1) {
    return (
      <span
        aria-hidden="true"
        className={cn('block animate-pulse bg-surface-muted', VARIANT_CLASSES[variant], className)}
      />
    )
  }

  return (
    <span aria-hidden="true" className={cn('flex flex-col gap-2', className)}>
      {Array.from({ length: lines }, (_, index) => (
        <span
          key={index}
          className={cn(
            'block animate-pulse bg-surface-muted',
            VARIANT_CLASSES.text,
            // Shorten the last line so the block reads as text, not a table.
            index === lines - 1 && 'w-2/3',
          )}
        />
      ))}
    </span>
  )
}
