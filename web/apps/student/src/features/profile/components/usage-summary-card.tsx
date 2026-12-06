import { getTranslations } from 'next-intl/server'

import type { ProgressSummary, UsageSummary } from '@scholarbot/api-client'

export interface Props {
  readonly usage: UsageSummary | null
  readonly progress: ProgressSummary | null
}

interface MeterProps {
  readonly label: string
  readonly used: number
  readonly limit: number
}

function usagePercent(used: number, limit: number): number {
  if (limit <= 0) return 0
  return Math.min(100, Math.max(0, Math.round((used / limit) * 100)))
}

function UsageMeter({ label, used, limit }: MeterProps) {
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
        className="h-1.5 overflow-hidden rounded-full bg-surface-container"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-label={label}
      >
        <div className="h-full rounded-full bg-brand-600" style={{ width: `${percent}%` }} />
      </div>
    </div>
  )
}

/** Today's AI questions and overall lessons completed. */
export async function UsageSummaryCard({ usage, progress }: Props) {
  const t = await getTranslations('profile.progress')

  if (!usage && !progress) return null

  return (
    <section className="space-y-3 rounded-3xl border border-border bg-surface-raised p-5">
      <h2 className="font-semibold leading-relaxed">{t('title')}</h2>
      {usage && usage.limit > 0 ? (
        <UsageMeter label={t('questionsAsked')} used={usage.used} limit={usage.limit} />
      ) : null}
      {progress ? (
        <UsageMeter label={t('lessonsRead')} used={progress.completed} limit={progress.total} />
      ) : null}
    </section>
  )
}
