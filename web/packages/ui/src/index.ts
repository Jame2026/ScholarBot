/**
 * `@scholarbot/ui` — Base UI wrappers and the ScholarBot design system.
 *
 * Apps import components from this barrel and never from `@base-ui/react`
 * directly (FRONTEND_ARCHITECTURE.md §5.1), so a Base UI upgrade is fixed in one
 * place. Import `@scholarbot/ui/styles.css` once in the root layout.
 */

export { cn } from './lib/cn'

export { Accordion, type AccordionItem, type AccordionProps } from './components/Accordion'
export { Badge, type BadgeProps, type BadgeVariant } from './components/Badge'
export {
  Button,
  type ButtonProps,
  type ButtonSize,
  type ButtonVariant,
} from './components/Button'
export { Card, type CardProps } from './components/Card'
export { Checkbox, type CheckboxProps } from './components/Checkbox'
export { DataTable, type DataTableProps } from './components/DataTable'
export { Dialog, type DialogProps, type DialogSize } from './components/Dialog'
export { EmptyState, type EmptyStateProps } from './components/EmptyState'
export { Field, type FieldProps } from './components/Field'
export {
  IconButton,
  type IconButtonProps,
  type IconButtonSize,
  type IconButtonVariant,
} from './components/IconButton'
export { Input, type InputProps } from './components/Input'
export { Markdown, type MarkdownProps } from './components/Markdown'
export { Menu, type MenuItem, type MenuProps } from './components/Menu'
export {
  Popover,
  type PopoverAlign,
  type PopoverProps,
  type PopoverSide,
} from './components/Popover'
export { Select, type SelectOption, type SelectProps } from './components/Select'
export { Skeleton, type SkeletonProps, type SkeletonVariant } from './components/Skeleton'
export { Spinner, type SpinnerProps, type SpinnerSize } from './components/Spinner'
export { Switch, type SwitchProps } from './components/Switch'
export { Tabs, type TabItem, type TabsProps } from './components/Tabs'
export { Textarea, type TextareaProps } from './components/Textarea'
export {
  ToastProvider,
  useToast,
  type ToastApi,
  type ToastOptions,
  type ToastProviderProps,
  type ToastVariant,
} from './components/Toast'
export { Tooltip, type TooltipProps, type TooltipSide } from './components/Tooltip'
