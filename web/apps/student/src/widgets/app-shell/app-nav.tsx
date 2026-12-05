import { getTranslations } from 'next-intl/server'

import type { Locale } from '@scholarbot/i18n'

import { AppLink as Link } from '@/shared/components/app-link'

export interface Props {
  readonly locale: Locale
}

/**
 * Authenticated student navigation.
 *
 * Plain links, server-rendered: the app shell must work on a low-end phone with a slow
 * connection, so the nav costs no JavaScript. The locale prefix is always explicit,
 * which keeps deep links unambiguous across locale switches (§7).
 *
 * It does not mark the current page (`aria-current`): the shell is a Server Component and
 * the pathname is only known on the client. A four-item tab bar is unambiguous without
 * it, and highlighting it would ship the whole nav as a client component (§11).
 */
export async function AppNav({ locale }: Props) {
  const t = await getTranslations()

  const links: ReadonlyArray<{ readonly href: string; readonly label: string }> = [
    { href: `/${locale}/lessons`, label: t('nav.lessons') },
    { href: `/${locale}/tutor`, label: t('nav.tutor') },
    { href: `/${locale}/subscription`, label: t('nav.subscription') },
    { href: `/${locale}/profile`, label: t('nav.profile') },
  ]

  return (
    <nav
      aria-label={t('nav.mainLabel')}
      className="flex items-center gap-1 overflow-x-auto"
    >
      {links.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          className="inline-flex min-h-11 shrink-0 items-center rounded-lg px-3 text-sm text-foreground-muted hover:bg-surface-muted dark:hover:bg-surface-raised"
        >
          {link.label}
        </Link>
      ))}
    </nav>
  )
}
