import { Switch as BaseSwitch } from '@base-ui/react/switch'
import type * as React from 'react'

import { cn } from '../../lib/cn'

/** Props for {@link Switch}. */
export interface SwitchProps extends Omit<React.ComponentProps<'span'>, 'color'> {
  /** Controlled on/off state. */
  checked?: boolean
  /** Uncontrolled initial state. */
  defaultChecked?: boolean
  /** Called with the next state. */
  onCheckedChange?: (checked: boolean) => void
  /** Disable interaction. */
  disabled?: boolean
  /** Form field name. */
  name?: string
  className?: string
}

/**
 * On/off toggle.
 *
 * Composes Base UI's `Switch`: the root is a 44px hit area, the track reacts to
 * `data-checked`, and `Switch.Thumb` slides via the same attribute so no JS
 * class toggling is needed. A hidden native input keeps form semantics.
 */
export function Switch({
  checked,
  defaultChecked,
  onCheckedChange,
  disabled,
  name,
  className,
  ...rest
}: SwitchProps) {
  return (
    <BaseSwitch.Root
      {...rest}
      checked={checked}
      defaultChecked={defaultChecked}
      onCheckedChange={(next) => onCheckedChange?.(next)}
      disabled={disabled}
      name={name}
      className={cn(
        'group inline-flex h-11 w-14 shrink-0 cursor-pointer items-center',
        'data-[disabled]:cursor-not-allowed data-[disabled]:opacity-60',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'relative flex h-7 w-full items-center rounded-full bg-border-strong p-0.5 transition-colors',
          'group-data-[checked]:bg-brand-600',
          'group-data-[focused]:outline-2 group-data-[focused]:outline-offset-2 group-data-[focused]:outline-brand-600',
        )}
      >
        <BaseSwitch.Thumb
          className={cn(
            'block size-6 rounded-full bg-white shadow-sm transition-transform',
            'data-[checked]:translate-x-6',
          )}
        />
      </span>
    </BaseSwitch.Root>
  )
}
