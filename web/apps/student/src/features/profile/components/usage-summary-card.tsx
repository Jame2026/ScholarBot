import { getTranslations } from 'next-intl/server'

import type { UsageSummary } from '@scholarbot/api-client'
import { Card } from '@scholarbot/ui'

export interface Props {
  readonly usage: UsageSummary
}

interface MeterProps {
  readonly label: string
  readonly used: number
  readonly limit: number
  readonly ariaLabel: string
}

function usagePercent(used: number, limit: number): number {
  if (limit <= 0) {
    return 0
  }

  return Math.min(100, Math.max(0, Math.round((used / limit) * 100)))
}

function UsageMeter({ label, used, limit, ariaLabel }: MeterProps) {
  const percent = usagePercent(used, limit)

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-sm">
        <span className="text-foreground-muted">{label}</span>
        <span>
          {used} / {limit}
        </span>
      </div>
      <div
        className="h-1.5 overflow-hidden rounded-full bg-border"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-label={ariaLabel}
      >
        <div className="h-full rounded-full bg-brand-600" style={{ width: `${percent}%` }} />
      </div>
    </div>
  )
}

/**
 * Usage summary from `/me` (`usage_counters`).
 *
 * The backend enforces the limits; this is a read-only display so a student can
 * see how much of the daily allowance is left.
 */
export async function UsageSummaryCard({ usage }: Props) {
  const t = await getTranslations('profile.progress')

  return (
    <Card title={t('title')}>
      <div className="space-y-3">
        <UsageMeter
          label={t('questionsAsked')}
          ariaLabel={t('questionsAsked')}
          used={usage.tutor_questions_used}
          limit={usage.tutor_questions_limit}
        />
        <UsageMeter
          label={t('lessonsRead')}
          ariaLabel={t('lessonsRead')}
          used={usage.lessons_read}
          limit={usage.lessons_read_limit}
        />
      </div>
    </Card>
  )
}
