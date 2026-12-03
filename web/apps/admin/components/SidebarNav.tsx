'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { useTranslate } from '@/components/LocaleProvider';

interface NavItem {
  href: string;
  labelKey: string;
  /** Only highlight for an exact match (used by the overview root link). */
  exact?: boolean;
}

interface NavSection {
  titleKey: string;
  items: readonly NavItem[];
}

const NAV_SECTIONS: readonly NavSection[] = [
  {
    titleKey: 'nav.sectionMain',
    items: [{ href: '/', labelKey: 'nav.overview', exact: true }],
  },
  {
    titleKey: 'nav.sectionBilling',
    items: [
      { href: '/users', labelKey: 'nav.users' },
      { href: '/subscriptions', labelKey: 'nav.subscriptions' },
      { href: '/orders', labelKey: 'nav.orders' },
    ],
  },
  {
    titleKey: 'nav.sectionContent',
    items: [
      { href: '/content', labelKey: 'nav.content' },
      { href: '/ingestion', labelKey: 'nav.ingestion' },
      { href: '/channel-posts', labelKey: 'nav.channelPosts' },
    ],
  },
  {
    titleKey: 'nav.sectionOps',
    items: [
      { href: '/llm/requests', labelKey: 'nav.llmRequests' },
      { href: '/llm/feedback', labelKey: 'nav.llmFeedback' },
    ],
  },
];

function isActive(pathname: string, item: NavItem): boolean {
  if (item.exact) {
    return pathname === item.href;
  }
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

/**
 * Fixed desktop sidebar. Navigation state is derived from the pathname so the
 * active item is correct on full loads and client transitions alike; the current
 * page is also announced with `aria-current` for screen readers.
 */
export function SidebarNav() {
  const pathname = usePathname();
  const t = useTranslate();

  return (
    <aside className="admin-sidebar flex flex-col gap-6 border-r border-slate-200 bg-slate-900 px-3 py-4 text-slate-100">
      <Link href="/" className="flex items-center gap-2 px-2 py-1 focus-visible:outline-white">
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
        {NAV_SECTIONS.map((section) => (
          <div key={section.titleKey}>
            <h2 className="px-2 pb-1 text-xs font-medium text-slate-400">{t(section.titleKey)}</h2>
            <ul className="flex flex-col gap-0.5">
              {section.items.map((item) => {
                const active = isActive(pathname, item);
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
