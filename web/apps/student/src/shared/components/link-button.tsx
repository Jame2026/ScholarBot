import { cn } from '@scholarbot/ui'

import { AppLink } from '@/shared/components/app-link'

/**
 * A navigation link styled as a button.
 *
 * Why not `<Button render={<Link/>}>`: Base UI's Button keeps `role="button"` for
 * anything that is not a literal `<a>` string element, which mislabels navigation
 * for screen readers and breaks `getByRole('link')`-style queries. A real anchor
 * with button styling is both more accessible and more robust.
 *
 * Class names mirror `@scholarbot/ui`'s Button variants so the two stay visually
 * identical, including the 44px `md` touch target.
 */

export type LinkButtonVariant = 'primary' | 'secondary' | 'ghost'
export type LinkButtonSize = 'sm' | 'md' | 'lg'

export interface Props {
  readonly href: string
  readonly variant?: LinkButtonVariant
  readonly size?: LinkButtonSize
  readonly fullWidth?: boolean
  readonly className?: string
  readonly children: React.ReactNode
  /** Marks the link as the current page (navigation affordances). */
  readonly 'aria-current'?: 'page' | undefined
}

const VARIANT_CLASSES: Readonly<Record<LinkButtonVariant, string>> = {
  primary: 'bg-brand-600 text-white shadow-sm hover:bg-brand-700 active:bg-brand-800',
  secondary:
    'border border-border-strong bg-surface-raised text-foreground shadow-sm hover:bg-surface-muted',
  ghost: 'bg-transparent text-foreground hover:bg-surface-muted',
}

const SIZE_CLASSES: Readonly<Record<LinkButtonSize, string>> = {
  sm: 'min-h-9 gap-1.5 rounded-sm px-3 text-sm',
  md: 'min-h-11 gap-2 rounded-md px-4 text-base',
  lg: 'min-h-13 gap-2.5 rounded-lg px-6 text-lg',
}

export function LinkButton({
  href,
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  className,
  children,
  'aria-current': ariaCurrent,
}: Props) {
  return (
    <AppLink
      href={href}
      aria-current={ariaCurrent}
      className={cn(
        'inline-flex select-none items-center justify-center text-center font-medium transition-colors',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        fullWidth && 'w-full',
        className,
      )}
    >
      {children}
    </AppLink>
  )
}
