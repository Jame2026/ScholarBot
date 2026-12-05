/**
 * `@scholarbot/ui` — Base UI wrappers and the ScholarBot design system.
 *
 * Apps import components from this barrel and never from `@base-ui/react`
 * directly (FRONTEND_ARCHITECTURE.md §5.1), so a Base UI upgrade is fixed in one
 * place. Import `@scholarbot/ui/styles.css` once in the root layout.
 *
 * Package layers (FRONTEND_ARCHITECTURE.md §3):
 * - `primitives/` — thin Base UI wrappers, one folder per component;
 * - `patterns/` — composites built from primitives;
 * - `tokens/` + `styles/` — CSS variables and the global stylesheet;
 * - `lib/` + `hooks/` — shared helpers.
 *
 * Everything an app needs is re-exported here; deep imports into `primitives/`
 * or `patterns/` are not part of the package API (§15).
 */

export { cn } from './lib/cn'
export * from './hooks'

export {
  Accordion,
  type AccordionItem,
  type AccordionProps,
  Badge,
  type BadgeProps,
  type BadgeVariant,
  Button,
  type ButtonProps,
  type ButtonSize,
  type ButtonVariant,
  Card,
  type CardProps,
  Checkbox,
  type CheckboxProps,
  Dialog,
  type DialogProps,
  type DialogSize,
  Field,
  type FieldProps,
  IconButton,
  type IconButtonProps,
  type IconButtonSize,
  type IconButtonVariant,
  Input,
  type InputProps,
  Menu,
  type MenuItem,
  type MenuProps,
  Popover,
  type PopoverAlign,
  type PopoverProps,
  type PopoverSide,
  Select,
  type SelectOption,
  type SelectProps,
  Skeleton,
  type SkeletonProps,
  type SkeletonVariant,
  Spinner,
  type SpinnerProps,
  type SpinnerSize,
  Switch,
  type SwitchProps,
  Tabs,
  type TabItem,
  type TabsProps,
  Textarea,
  type TextareaProps,
  ToastProvider,
  useToast,
  type ToastApi,
  type ToastOptions,
  type ToastProviderProps,
  type ToastVariant,
  Tooltip,
  type TooltipProps,
  type TooltipSide,
} from './primitives'

export {
  DataTable,
  type DataTableProps,
  EmptyState,
  type EmptyStateProps,
  Markdown,
  type MarkdownProps,
} from './patterns'
