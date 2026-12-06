'use client'

import { usePathname } from 'next/navigation'

import { cn } from '@scholarbot/ui'

import { AppLink as Link } from '@/shared/components/app-link'
import { BookIcon, PlanIcon, ProgressIcon, TutorIcon, UserIcon } from '@/shared/components/icons'

export interface NavLabels {
  readonly main: string
  readonly lessons: string
  readonly tutor: string
  readonly progress: string
  readonly plans: string
  readonly account: string
}

export interface Props {
  readonly locale: string
  readonly labels: NavLabels
  readonly variant: 'top' | 'bottom'
}

/** Primary student navigation; a top tab row on desktop, a bottom tab bar on phones. */
export function AppNav({ locale, labels, variant }: Props) {
  const pathname = usePathname()
  const items = [
    { href: `/${locale}/lessons`, label: labels.lessons, Icon: BookIcon },
    { href: `/${locale}/tutor`, label: labels.tutor, Icon: TutorIcon },
    { href: `/${locale}/progress`, label: labels.progress, Icon: ProgressIcon },
    { href: `/${locale}/subscription`, label: labels.plans, Icon: PlanIcon },
    { href: `/${locale}/profile`, label: labels.account, Icon: UserIcon },
  ]
  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`) ||
    (href.endsWith('/subscription') && pathname.startsWith(`/${locale}/checkout`))

  if (variant === 'top') {
    return (
      <nav aria-label={labels.main} className="hidden md:block">
        <ul className="flex items-center gap-1">
          {items.map(({ href, label, Icon }) => (
            <li key={href}>
              <Link
                href={href}
                aria-current={isActive(href) ? 'page' : undefined}
                className="inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm text-foreground-muted hover:bg-surface-muted aria-[current=page]:bg-brand-100 aria-[current=page]:font-semibold aria-[current=page]:text-brand-700"
              >
                <Icon size={18} />
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    )
  }

  return (
    <nav
      aria-label={labels.main}
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface-raised pb-[var(--safe-area-bottom)] md:hidden"
    >
      <ul className="mx-auto grid max-w-lg grid-cols-5 gap-1 px-2 py-2">
        {items.map(({ href, label, Icon }) => (
          <li key={href}>
            <Link
              href={href}
              aria-current={isActive(href) ? 'page' : undefined}
              className={cn(
                'flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-2xl px-1 text-center text-[11px] leading-tight text-foreground-muted',
                'aria-[current=page]:bg-brand-100 aria-[current=page]:font-semibold aria-[current=page]:text-brand-700',
              )}
            >
              <Icon size={20} />
              <span className="line-clamp-2">{label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
