import { describe, expect, it } from 'vitest';

import { ADMIN_NAV_SECTIONS, isNavItemActive } from '@admin/widgets/app-shell/lib/navigation';
import { ADMIN_DASHBOARD_SEGMENTS, ADMIN_ROUTES } from '@admin/shared/constants/routes';

/**
 * The sidebar is the only navigation the back office has, so its model is worth
 * asserting: every dashboard route must be reachable, each link must be unique, and
 * the active-item rule must not light up a parent when a sibling segment is open.
 */
describe('ADMIN_NAV_SECTIONS', () => {
  const items = ADMIN_NAV_SECTIONS.flatMap((section) => [...section.items]);

  it('links every dashboard segment, directly or through its child pages, with no duplicates', () => {
    const dashboardLinks = items
      .map((item) => item.href)
      .filter((href) => href !== ADMIN_ROUTES.home);
    for (const segment of ADMIN_DASHBOARD_SEGMENTS) {
      const reachable = dashboardLinks.some(
        (href) => href === segment || href.startsWith(`${segment}/`),
      );
      expect(reachable, `${segment} is not reachable from the sidebar`).toBe(true);
    }
    expect(new Set(dashboardLinks).size).toBe(dashboardLinks.length);
  });

  it('only links routes that exist under a dashboard segment', () => {
    const dashboardLinks = items
      .map((item) => item.href)
      .filter((href) => href !== ADMIN_ROUTES.home);
    for (const href of dashboardLinks) {
      const owned = ADMIN_DASHBOARD_SEGMENTS.some(
        (segment) => href === segment || href.startsWith(`${segment}/`),
      );
      expect(owned, `${href} is outside every dashboard segment`).toBe(true);
    }
  });

  it('gives every item a catalog key so no link renders as a raw key', () => {
    for (const item of items) {
      expect(item.labelKey.startsWith('nav.')).toBe(true);
    }
    for (const section of ADMIN_NAV_SECTIONS) {
      expect(section.titleKey.startsWith('nav.section')).toBe(true);
    }
  });
});

describe('isNavItemActive', () => {
  const users = { href: '/admin/users', labelKey: 'nav.users', icon: 'group' } as const;
  const home = { href: '/admin', labelKey: 'nav.overview', icon: 'dashboard', exact: true } as const;

  it('matches the segment itself and its detail pages', () => {
    expect(isNavItemActive('/admin/users', users)).toBe(true);
    expect(isNavItemActive('/admin/users/usr_01', users)).toBe(true);
  });

  it('does not match a sibling segment that merely shares a prefix', () => {
    expect(isNavItemActive('/admin/users-archive', users)).toBe(false);
  });

  it('only matches the root link exactly', () => {
    expect(isNavItemActive('/admin', home)).toBe(true);
    expect(isNavItemActive('/admin/users', home)).toBe(false);
  });
});

describe('ADMIN_ROUTES', () => {
  it('encodes identifiers so an id with a slash cannot break the URL', () => {
    expect(ADMIN_ROUTES.user('usr/01')).toBe('/admin/users/usr%2F01');
    expect(ADMIN_ROUTES.order('ord 01')).toBe('/admin/orders/ord%2001');
    expect(ADMIN_ROUTES.lessonReview('lsn_01')).toBe('/admin/lessons-review/lsn_01');
  });

  it('points the review and channel surfaces at their renamed segments', () => {
    expect(ADMIN_ROUTES.lessonsReview).toBe('/admin/lessons-review');
    expect(ADMIN_ROUTES.channelsPosts).toBe('/admin/channels-posts');
    expect(ADMIN_ROUTES.llmUsageRequests).toBe('/admin/llm-usage/requests');
    expect(ADMIN_ROUTES.llmUsageFeedback).toBe('/admin/llm-usage/feedback');
    expect(ADMIN_ROUTES.auditLog).toBe('/admin/audit-log');
  });
});
