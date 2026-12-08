/**
 * Dashboard app shell: the fixed sidebar, the top bar and the staff role gate.
 *
 * Routes import `AppShell` only; the individual pieces stay internal so the shell
 * can be re-composed without touching every page.
 */
export { AppShell, type AppShellProps } from './components/app-shell'
export { SidebarNav } from './components/sidebar-nav'
export { TopBar, type TopBarProps } from './components/top-bar'
export {
  ADMIN_NAV_SECTIONS,
  isNavItemActive,
  type AdminNavItem,
  type AdminNavSection,
} from './lib/navigation'
