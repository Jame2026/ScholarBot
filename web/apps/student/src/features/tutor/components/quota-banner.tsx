'use client'

import { useTranslations } from 'next-intl'

import { cn, Badge } from '@scholarbot/ui'

import { AppLink as Link } from '@/shared/components/app-link'

import { isQuotaExhausted, remainingQuota, type TutorQuota } from '../types'

export interface Props {
  readonly locale: string
  readonly quota: TutorQuota
  readonly className?: string
}

/**
 * Remaining daily tutor quota.
 *
 * The numbers come from `/me` usage (backend entitlements) — the UI never
 * re-implements plan limits (FRONTEND_ARCHITECTURE.md §4). At zero questions left
 * the banner becomes the upgrade path, which is the only way to continue asking.
 */
export function QuotaBanner({ locale, quota, className }: Props) {
  const t = useTranslations('tutor.quota')
  const remaining = remainingQuota(quota)
  const exhausted = isQuotaExhausted(quota)

  return (
    <div
      data-quota-exhausted={exhausted ? 'true' : 'false'}
      className={cn(
        'flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm',
        exhausted
          ? 'border-warning-500 bg-warning-500/10 text-warning-600'
          : 'border-border bg-surface-muted text-foreground-muted',
        className,
      )}
    >
      <span className="flex items-center gap-2">
        <Badge variant={exhausted ? 'warning' : 'info'}>{t('label')}</Badge>
        <span>
          {exhausted
            ? t('exhausted')
            : t('remaining', { remaining, limit: quota.limit })}
        </span>
      </span>

      {exhausted ? (
        <Link
          href={`/${locale}/subscription`}
          className="rounded-lg bg-warning-600 px-3 py-1.5 text-sm font-medium text-white"
        >
          {t('upgrade')}
        </Link>
      ) : null}
    </div>
  )
}
