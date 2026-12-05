import { Field as BaseField } from '@base-ui/react/field'
import { cloneElement, isValidElement, type ReactNode } from 'react'

import { cn } from '../../lib/cn'

/** Props for {@link Field}. */
export interface FieldProps {
  /** Visible label, associated with the control for assistive tech. */
  label?: ReactNode
  /** Helper text shown below the control when there is no error. */
  description?: ReactNode
  /**
   * Error message. Passing a value marks the control invalid; an empty or
   * `undefined` value clears it. External validation (React Hook Form, Zod) is
   * expected to drive this, so no render-prop is needed.
   */
  error?: ReactNode
  /**
   * Marks the field required: shows the required marker and injects `required`
   * onto the child control (Base UI's `Field.Root` has no `required` of its own).
   */
  required?: boolean
  /** Disables the field and its control. */
  disabled?: boolean
  /** Forwarded to the field root; also used to derive description/error ids. */
  id?: string
  /** Forwarded to the field root for form submission. */
  name?: string
  className?: string
  /** The control (Input, Textarea, Select, Checkbox, Switch, ...). */
  children: ReactNode
}

/**
 * Accessible label + description + error wrapper.
 *
 * Composes Base UI's `Field` so any Base UI control inside (Input, Select,
 * Checkbox, Switch) is automatically labelled and marked `data-invalid` /
 * `data-valid`. The error is rendered only when `error` is non-empty and is
 * announced via `role="alert"` so a screen reader hears validation feedback.
 */
export function Field({
  label,
  description,
  error,
  required,
  disabled,
  id,
  name,
  className,
  children,
}: FieldProps) {
  const hasError = error !== undefined && error !== null && error !== ''

  // Base UI's Field.Root has no `required` prop, so the flag is forwarded to the
  // control itself, which is what browsers and screen readers actually read.
  const control =
    required && isValidElement(children)
      ? cloneElement(children as React.ReactElement<{ required?: boolean }>, { required: true })
      : children

  return (
    <BaseField.Root
      id={id}
      name={name}
      disabled={disabled}
      invalid={hasError}
      className={cn('flex flex-col gap-1.5', className)}
    >
      {label === undefined ? null : (
        <BaseField.Label className="text-sm font-medium text-foreground">
          {label}
          {required ? (
            <span aria-hidden="true" className="ms-1 text-danger-600">
              *
            </span>
          ) : null}
        </BaseField.Label>
      )}

      {control}

      {description === undefined ? null : (
        <BaseField.Description className="text-sm text-foreground-muted data-[disabled]:opacity-70">
          {description}
        </BaseField.Description>
      )}

      {/*
       * `match` forces Base UI to render the error whenever we pass one, even
       * when the control's own ValidityState is valid (external validation).
       * Base UI also wires it into the control's `aria-describedby`.
       */}
      <BaseField.Error
        match={hasError}
        role="alert"
        aria-live="polite"
        className="text-sm font-medium text-danger-600"
      >
        {hasError ? error : null}
      </BaseField.Error>
    </BaseField.Root>
  )
}
