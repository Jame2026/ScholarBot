/**
 * Client providers for the admin app.
 *
 * `query-provider.tsx` is intentionally absent: `@tanstack/react-query` is not a
 * dependency of `@scholarbot/admin`, and the dashboard's data all arrives through
 * Server Components with URL-driven table state, so there is no client query cache
 * to configure (FRONTEND_ARCHITECTURE §9.4).
 */
export { AppProviders, type AppProvidersProps } from './app-providers';
export { AppToastProvider, type AppToastProviderProps } from './toast-provider';
export {
  ThemeProvider,
  useTheme,
  useThemeToggle,
  type AdminTheme,
  type ThemeProviderProps,
} from './theme-provider';
