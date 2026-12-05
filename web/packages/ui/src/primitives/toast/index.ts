/**
 * Public entry for the `toast` folder.
 *
 * The folder holds the component, its stories, its tests, and this barrel; deep
 * imports are not part of the package API (FRONTEND_ARCHITECTURE.md §15).
 */

export {
  ToastProvider,
  useToast,
  type ToastApi,
  type ToastOptions,
  type ToastProviderProps,
  type ToastVariant,
} from './toast'
