'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { useTranslate } from '@admin/i18n/locale-provider';
import { Icon } from '@admin/shared/components/icon';
import { ADMIN_ROUTES } from '@admin/shared/constants/routes';
import { ADMIN_NAV_SECTIONS, isNavItemActive, type AdminNavItem } from '../lib/navigation';
import { SignOutButton } from './sign-out-button';

export interface SidebarNavProps {
  staff: { displayName: string; role: string };
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? [parts[0], parts[parts.length - 1]] : parts;
  return letters.map((part) => Array.from(part ?? '')[0] ?? '').join('').toUpperCase() || '?';
}

/**
 * Fixed desktop sidebar: brand, navigation and the signed-in staff member.
 * Active state comes from the pathname so it is right on full loads and client
 * transitions alike, and is announced with `aria-current`.
 */
export function SidebarNav({ staff }: SidebarNavProps) {
  const pathname = usePathname() ?? ADMIN_ROUTES.home;
  const t = useTranslate();

  return (
    <aside className="admin-sidebar sticky top-0 flex h-dvh flex-col justify-between gap-6 overflow-y-auto border-e border-border bg-surface-muted p-4">
      <div className="flex flex-col gap-6">
        <Link href={ADMIN_ROUTES.home} className="flex items-center gap-3 rounded-md px-2 py-1">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-600 text-white">
            <Icon name="school" className="size-5" />
          </span>
          <span className="flex flex-col leading-tight">
            <span className="font-display text-base font-semibold text-foreground">
              {t('common.appName')}
            </span>
            <span className="text-xs text-foreground-muted">{t('common.backOffice')}</span>
          </span>
        </Link>

        <nav aria-label={t('common.backOffice')} className="flex flex-col gap-4">
          {ADMIN_NAV_SECTIONS.map((section) => (
            <div key={section.titleKey} className="flex flex-col gap-1">
              <h2 className="px-3 text-xs font-medium text-foreground-muted">{t(section.titleKey)}</h2>
              <ul className="flex flex-col gap-0.5">
                {section.items.map((item: AdminNavItem) => {
                  const active = isNavItemActive(pathname, item);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        aria-current={active ? 'page' : undefined}
                        className={[
                          'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-semibold transition-colors',
                          active
                            ? 'bg-surface-container text-brand-600'
                            : 'text-foreground-muted hover:bg-surface-container-high hover:text-foreground',
                        ].join(' ')}
                      >
                        <Icon name={item.icon} className="size-5 shrink-0" />
                        <span className="min-w-0 truncate">{t(item.labelKey)}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
      </div>

      <div className="flex items-center gap-3 border-t border-border px-2 pt-4">
        <span
          aria-hidden="true"
          className="grid size-9 shrink-0 place-items-center rounded-full bg-secondary-container text-xs font-semibold text-on-secondary-container"
        >
          {initialsOf(staff.displayName)}
        </span>
        <span className="flex min-w-0 flex-1 flex-col leading-tight">
          <span className="truncate text-sm font-medium text-foreground">{staff.displayName}</span>
          <span className="truncate text-xs text-foreground-muted">{t(`roles.${staff.role}`)}</span>
        </span>
        <SignOutButton compact />
      </div>
    </aside>
  );
}
