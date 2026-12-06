import { Button as BaseButton } from '@base-ui/react/button'
import type * as React from 'react'

import { cn } from '../../lib/cn'
import { Spinner } from '../spinner'

/** Visual emphasis of a button. */
export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'

/** Size ladder; `md` meets the 44px minimum touch target. */
export type ButtonSize = 'sm' | 'md' | 'lg'

/** Props for {@link Button}. */
export interface ButtonProps extends Omit<React.ComponentProps<'button'>, 'color'> {
  /** Visual emphasis. Defaults to `primary`. */
  variant?: ButtonVariant
  /** Size; `md` is the accessible minimum (44px). Defaults to `md`. */
  size?: ButtonSize
  /** Show a spinner and block interaction without changing layout width. */
  loading?: boolean
  /** Stretch to the full inline size of the container. */
  fullWidth?: boolean
  /** Element to render in place of `<button>`, e.g. a Next.js `Link`. */
  render?: React.ReactElement<Record<string, unknown>>
  /**
   * Set to `false` when `render` targets a non-`<button>` element (such as an
   * anchor) so Base UI drops native button semantics instead of warning.
   */
  nativeButton?: boolean
  /** Keep the button focusable when disabled (Base UI passthrough). */
  focusableWhenDisabled?: boolean
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-brand-600 text-white shadow-sm hover:bg-brand-700 active:bg-brand-800 data-[disabled]:bg-brand-300',
  secondary:
    'border border-border-strong bg-surface-raised text-foreground shadow-sm hover:bg-surface-muted active:bg-surface-muted data-[disabled]:text-foreground-muted',
  ghost:
    'bg-transparent text-foreground hover:bg-surface-muted active:bg-surface-muted data-[disabled]:text-foreground-muted',
  danger:
    'bg-danger-600 text-white shadow-sm hover:bg-danger-500 active:bg-danger-600 data-[disabled]:bg-danger-500/50',
}

const SIZE_CLASSES: Record<ButtonSize, string> = {
  // 36px — secondary actions in dense toolbars only, never the primary CTA.
  sm: 'min-h-9 gap-1.5 rounded-control-sm px-3 text-sm',
  // 44px — the minimum comfortable touch target (FRONTEND_ARCHITECTURE.md §5.6).
  md: 'min-h-11 gap-2 rounded-control px-4 text-base',
  lg: 'min-h-13 gap-2.5 rounded-control-lg px-6 text-lg',
}

/**
 * Primary action button.
 *
 * Composes Base UI's `Button` for accessible press/focus behavior and renders
 * loading via `aria-busy` + `data-disabled` styling rather than class toggling.
 */
export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  fullWidth = false,
  className,
  disabled,
  render,
  nativeButton,
  focusableWhenDisabled,
  role,
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  const isDisabled = disabled === true || loading

  // Base UI gives every Button `role="button"`, which is an accessibility
  // antipattern when `render` targets an anchor (a link that claims to be a
  // button). Default such anchors to `role="link"`; an explicit role always wins.
  const renderIsAnchor =
    render !== undefined && typeof render.type === 'string' && render.type === 'a'
  const resolvedRole = role ?? (renderIsAnchor ? 'link' : undefined)

  return (
    <BaseButton
      {...rest}
      // `type` is a button-only attribute; on an anchor it would mean a MIME type.
      type={renderIsAnchor ? undefined : type}
      role={resolvedRole}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      render={render}
      nativeButton={renderIsAnchor ? (nativeButton ?? false) : nativeButton}
      focusableWhenDisabled={focusableWhenDisabled}
      className={cn(
        'relative inline-flex select-none items-center justify-center font-medium transition-colors',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600',
        'data-[disabled]:cursor-not-allowed data-[disabled]:opacity-70',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        fullWidth && 'w-full',
        className,
      )}
    >
      {loading ? (
        <Spinner
          size={size === 'lg' ? 'md' : 'sm'}
          label=""
          className="pointer-events-none absolute inset-0 m-auto"
        />
      ) : null}
      {/* Keep the label in flow while loading so the button never changes width. */}
      <span className={cn('inline-flex items-center gap-2', loading && 'invisible')}>
        {children}
      </span>
    </BaseButton>
  )
}
