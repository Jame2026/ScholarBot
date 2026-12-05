import { cn } from '../../lib/cn'

/** Diameter ladder for the spinner. */
export type SpinnerSize = 'sm' | 'md' | 'lg'

/** Props for {@link Spinner}. */
export interface SpinnerProps {
  /** Visual size. Defaults to `md`. */
  size?: SpinnerSize
  /** Accessible label. Pass `''` for a decorative spinner inside a busy button. */
  label?: string
  className?: string
}

const SIZE_CLASSES: Record<SpinnerSize, string> = {
  sm: 'size-4 border-2',
  md: 'size-5 border-2',
  lg: 'size-8 border-[3px]',
}

/**
 * Indeterminate loading indicator.
 *
 * `role="status"` announces the label politely; a blank label drops the role so
 * the spinner is purely decorative inside an element that already sets
 * `aria-busy`. Animation is disabled by the global reduced-motion rule.
 */
export function Spinner({ size = 'md', label = 'កំពុងផ្ទុក...', className }: SpinnerProps) {
  const decorative = label.length === 0

  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <span
        aria-hidden={decorative || undefined}
        role={decorative ? undefined : 'status'}
        className={cn(
          'inline-block animate-spin rounded-full border-current border-t-transparent',
          'text-brand-600 motion-reduce:animate-none',
          SIZE_CLASSES[size],
        )}
      />
      {decorative ? null : <span className="sr-only">{label}</span>}
    </span>
  )
}
