import { ADMIN_ROUTES } from '@/shared/constants/routes';

/**
 * Sidebar navigation model.
 *
 * Kept as data (not JSX) so the shell can render it, a test can assert the route
 * coverage against `ADMIN_ROUTES`, and adding a dashboard surface is one entry
 * rather than a new branch in the sidebar. Labels are catalog keys, resolved at
 * render time so the same tree serves both locales.
 */

export interface AdminNavItem {
  href: string;
  /** Catalog key under `nav.*`. */
  labelKey: string;
  /** Only highlight on an exact match (the overview root link). */
  exact?: boolean;
}

export interface AdminNavSection {
  /** Catalog key under `nav.section*`. */
  titleKey: string;
  items: readonly AdminNavItem[];
}

export const ADMIN_NAV_SECTIONS: readonly AdminNavSection[] = [
  {
    titleKey: 'nav.sectionMain',
    items: [{ href: ADMIN_ROUTES.home, labelKey: 'nav.overview', exact: true }],
  },
  {
    titleKey: 'nav.sectionBilling',
    items: [
      { href: ADMIN_ROUTES.users, labelKey: 'nav.users' },
      { href: ADMIN_ROUTES.subscriptions, labelKey: 'nav.subscriptions' },
      { href: ADMIN_ROUTES.orders, labelKey: 'nav.orders' },
      { href: ADMIN_ROUTES.plans, labelKey: 'nav.plans' },
    ],
  },
  {
    titleKey: 'nav.sectionContent',
    items: [
      { href: ADMIN_ROUTES.lessonsReview, labelKey: 'nav.content' },
      { href: ADMIN_ROUTES.ingestion, labelKey: 'nav.ingestion' },
      { href: ADMIN_ROUTES.channelsPosts, labelKey: 'nav.channelPosts' },
    ],
  },
  {
    titleKey: 'nav.sectionOps',
    items: [
      { href: ADMIN_ROUTES.llmUsageRequests, labelKey: 'nav.llmRequests' },
      { href: ADMIN_ROUTES.llmUsageFeedback, labelKey: 'nav.llmFeedback' },
      { href: ADMIN_ROUTES.auditLog, labelKey: 'nav.auditLog' },
    ],
  },
];

/** True when `pathname` is inside the item's segment (exact for the root link). */
export function isNavItemActive(pathname: string, item: AdminNavItem): boolean {
  if (item.exact) {
    return pathname === item.href;
  }
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}
