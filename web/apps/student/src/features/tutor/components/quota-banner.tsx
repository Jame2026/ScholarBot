'use client'

import { useTranslations } from 'next-intl'

import { cn } from '@scholarbot/ui'

import { AppLink as Link } from '@/shared/components/app-link'
import { BoltIcon } from '@/shared/components/icons'

import { isQuotaExhausted, remainingQuota, type TutorQuota } from '../types'

export interface Props {
  readonly locale: string
  readonly quota: TutorQuota
  readonly className?: string
}

/** Today's remaining AI questions, with the upgrade path. */
export function QuotaBanner({ locale, quota, className }: Props) {
  const t = useTranslations('tutor.quota')
  const exhausted = isQuotaExhausted(quota)

  if (quota.limit <= 0) {
    return null
  }

  return (
    <div
      data-quota-exhausted={exhausted ? 'true' : 'false'}
      className={cn(
        'flex items-center justify-between gap-3 rounded-3xl border px-4 py-3 text-sm',
        exhausted
          ? 'border-warning-500/50 bg-warning-container text-warning-600'
          : 'border-border bg-brand-50 text-foreground',
        className,
      )}
    >
      <span className="flex items-center gap-2">
        <BoltIcon size={18} className="shrink-0 text-tertiary" />
        <span>
          {exhausted
            ? t('exhausted')
            : t('remaining', { remaining: remainingQuota(quota), limit: quota.limit })}
        </span>
      </span>
      <Link
        href={`/${locale}/subscription`}
        className="shrink-0 font-medium text-brand-700 underline-offset-2 hover:underline"
      >
        {t('upgrade')}
      </Link>
    </div>
  )
}
