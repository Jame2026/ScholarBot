import type { IconName } from '@admin/shared/components/icon';
import { ADMIN_ROUTES } from '@admin/shared/constants/routes';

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
  icon: IconName;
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
    items: [{ href: ADMIN_ROUTES.home, labelKey: 'nav.overview', icon: 'dashboard', exact: true }],
  },
  {
    titleKey: 'nav.sectionBilling',
    items: [
      { href: ADMIN_ROUTES.users, labelKey: 'nav.users', icon: 'group' },
      { href: ADMIN_ROUTES.subscriptions, labelKey: 'nav.subscriptions', icon: 'card' },
      { href: ADMIN_ROUTES.orders, labelKey: 'nav.orders', icon: 'receipt' },
      { href: ADMIN_ROUTES.plans, labelKey: 'nav.plans', icon: 'sell' },
    ],
  },
  {
    titleKey: 'nav.sectionContent',
    items: [
      { href: ADMIN_ROUTES.lessonsReview, labelKey: 'nav.content', icon: 'rateReview' },
      { href: ADMIN_ROUTES.ingestion, labelKey: 'nav.ingestion', icon: 'uploadFile' },
      { href: ADMIN_ROUTES.channelsPosts, labelKey: 'nav.channelPosts', icon: 'campaign' },
    ],
  },
  {
    titleKey: 'nav.sectionOps',
    items: [
      { href: ADMIN_ROUTES.llmUsageRequests, labelKey: 'nav.llmRequests', icon: 'smartToy' },
      { href: ADMIN_ROUTES.llmUsageFeedback, labelKey: 'nav.llmFeedback', icon: 'thumbUp' },
      { href: ADMIN_ROUTES.auditLog, labelKey: 'nav.auditLog', icon: 'history' },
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
