import { Button as BaseButton } from '@base-ui/react/button'
import type * as React from 'react'

import { cn } from '../../lib/cn'
import { Spinner } from '../spinner'

/** Visual emphasis of an icon button. */
export type IconButtonVariant = 'ghost' | 'secondary' | 'danger'

/** Size ladder; `md` meets the 44px minimum touch target. */
export type IconButtonSize = 'sm' | 'md' | 'lg'

/** Props for {@link IconButton}. */
export interface IconButtonProps extends Omit<React.ComponentProps<'button'>, 'color'> {
  /** Required accessible name; icon buttons have no visible text. */
  label: string
  /** Visual emphasis. Defaults to `ghost`. */
  variant?: IconButtonVariant
  /** Size; `md` is the accessible minimum (44px). Defaults to `md`. */
  size?: IconButtonSize
  /** Show a spinner and block interaction. */
  loading?: boolean
  /** Element to render in place of `<button>`, e.g. a Next.js `Link`. */
  render?: React.ReactElement<Record<string, unknown>>
}

const VARIANT_CLASSES: Record<IconButtonVariant, string> = {
  ghost:
    'bg-transparent text-foreground hover:bg-surface-muted active:bg-surface-muted data-[disabled]:text-foreground-muted',
  secondary:
    'border border-border-strong bg-surface-raised text-foreground hover:bg-surface-muted data-[disabled]:text-foreground-muted',
  danger:
    'bg-transparent text-danger-600 hover:bg-danger-500/10 active:bg-danger-500/15 data-[disabled]:text-foreground-muted',
}

const SIZE_CLASSES: Record<IconButtonSize, string> = {
  sm: 'size-9 rounded-sm',
  md: 'size-11 rounded-md',
  lg: 'size-13 rounded-lg',
}

/**
 * Square, icon-only button.
 *
 * Composes Base UI's `Button` so `data-disabled`/focus behavior matches
 * {@link Button}, and `render` supports rendering as a Next.js `Link`.
 * `aria-label` always carries the accessible name.
 */
export function IconButton({
  label,
  variant = 'ghost',
  size = 'md',
  loading = false,
  disabled,
  className,
  render,
  children,
  type = 'button',
  ...rest
}: IconButtonProps) {
  const isDisabled = disabled === true || loading

  return (
    <BaseButton
      {...rest}
      type={type}
      disabled={isDisabled}
      aria-label={label}
      aria-busy={loading || undefined}
      render={render}
      className={cn(
        'inline-flex select-none items-center justify-center transition-colors',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600',
        'data-[disabled]:cursor-not-allowed data-[disabled]:opacity-70',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className,
      )}
    >
      {loading ? <Spinner size="sm" label="" /> : <span aria-hidden="true">{children}</span>}
    </BaseButton>
  )
}
