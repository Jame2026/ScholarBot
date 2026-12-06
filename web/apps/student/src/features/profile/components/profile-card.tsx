import { getTranslations } from 'next-intl/server'

import type { MeResponse } from '@scholarbot/api-client'
import type { Locale } from '@scholarbot/i18n'
import { formatDate } from '@scholarbot/utils'

import { UserIcon } from '@/shared/components/icons'

export interface Props {
  readonly me: MeResponse
  readonly gradeName: string | null
  readonly locale: Locale
}

/** The signed-in student's name, grade, and join date. */
export async function ProfileCard({ me, gradeName, locale }: Props) {
  const t = await getTranslations('profile')

  return (
    <section className="flex items-center gap-4 rounded-3xl border border-border bg-surface-raised p-5">
      <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-700">
        <UserIcon size={28} />
      </span>
      <div className="min-w-0 space-y-0.5">
        <h2 className="truncate text-lg font-semibold leading-relaxed">{me.display_name}</h2>
        {gradeName ? <p className="text-sm text-foreground-muted">{gradeName}</p> : null}
        <p className="text-xs text-foreground-muted">
          {t('accountSince', { date: formatDate(me.created_at, locale) })}
        </p>
      </div>
    </section>
  )
}
