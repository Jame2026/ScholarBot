'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { useTranslate } from '@/i18n/locale-provider';
import { ADMIN_ROUTES } from '@/shared/constants/routes';
import {
  ADMIN_NAV_SECTIONS,
  isNavItemActive,
  type AdminNavItem,
} from '../lib/navigation';

/**
 * Fixed desktop sidebar. Navigation state is derived from the pathname so the
 * active item is correct on full loads and client transitions alike; the current
 * page is also announced with `aria-current` for screen readers.
 */
export function SidebarNav() {
  const pathname = usePathname() ?? ADMIN_ROUTES.home;
  const t = useTranslate();

  return (
    <aside className="admin-sidebar flex flex-col gap-6 border-r border-slate-200 bg-slate-900 px-3 py-4 text-slate-100">
      <Link href={ADMIN_ROUTES.home} className="flex items-center gap-2 px-2 py-1 focus-visible:outline-white">
        <span
          aria-hidden="true"
          className="grid size-8 place-items-center rounded-md bg-blue-600 text-sm font-bold text-white"
        >
          SB
        </span>
        <span className="flex flex-col leading-tight">
          <span className="text-sm font-semibold">{t('common.appName')}</span>
          <span className="text-xs text-slate-400">{t('common.backOffice')}</span>
        </span>
      </Link>

      <nav aria-label={t('common.backOffice')} className="flex flex-col gap-5">
        {ADMIN_NAV_SECTIONS.map((section) => (
          <div key={section.titleKey}>
            <h2 className="px-2 pb-1 text-xs font-medium text-slate-400">{t(section.titleKey)}</h2>
            <ul className="flex flex-col gap-0.5">
              {section.items.map((item: AdminNavItem) => {
                const active = isNavItemActive(pathname, item);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? 'page' : undefined}
                      className={[
                        'block rounded-md px-2 py-2 text-sm transition-colors',
                        'focus-visible:outline-white',
                        active
                          ? 'bg-blue-600 font-medium text-white'
                          : 'text-slate-200 hover:bg-slate-800 hover:text-white',
                      ].join(' ')}
                    >
                      {t(item.labelKey)}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
    </aside>
  );
}
