import { getTranslations } from 'next-intl/server'

import type { Locale } from '@scholarbot/i18n'
import { Card } from '@scholarbot/ui'
import { formatDate } from '@scholarbot/utils'

import type { SessionIdentity } from '@/shared/lib/session-identity'

export interface Props {
  readonly identity: SessionIdentity
  readonly createdAt: string
  readonly locale: Locale
}

/**
 * Student profile card.
 *
 * Shows the identity the backend resolved from Telegram; `initDataUnsafe` is
 * never used as an identity source (FRONTEND_ARCHITECTURE.md §6).
 */
export async function ProfileCard({ identity, createdAt, locale }: Props) {
  const t = await getTranslations('profile')
  const fullName = [identity.first_name, identity.last_name].filter(Boolean).join(' ')

  return (
    <Card title={fullName} description={t('telegram.title')}>
      <dl className="grid gap-2 text-sm">
        <div className="flex items-center justify-between gap-3">
          <dt className="text-foreground-muted">{t('telegram.username')}</dt>
          <dd className="text-right">
            {identity.username ? `@${identity.username}` : t('telegram.noUsername')}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="text-foreground-muted">{t('accountSince', { date: '' })}</dt>
          <dd className="text-right">{formatDate(createdAt, locale)}</dd>
        </div>
      </dl>
    </Card>
  )
}
