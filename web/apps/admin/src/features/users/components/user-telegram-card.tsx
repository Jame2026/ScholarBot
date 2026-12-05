import type { AdminUserDetail } from '@scholarbot/api-client';

import { Badge, Card, EmptyState } from '@scholarbot/ui';

import { getTranslator } from '@/i18n/request';

export interface UserTelegramCardProps {
  accounts: AdminUserDetail['telegram_accounts'];
}

/** Linked Telegram identities; the bot is the primary student channel. */
export async function UserTelegramCard({ accounts }: UserTelegramCardProps) {
  const t = await getTranslator();
  if (accounts.length === 0) {
    return (
      <Card title={t('users.detail.telegram')}>
        <EmptyState title={t('users.detail.noTelegram')} />
      </Card>
    );
  }

  return (
    <Card title={t('users.detail.telegram')}>
      <ul className="flex flex-col divide-y divide-slate-100">
        {accounts.map((account) => (
          <li key={account.telegram_id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
            <code className="text-xs text-slate-600">{account.telegram_id}</code>
            <span className="text-slate-900">
              {[account.first_name, account.last_name].filter(Boolean).join(' ') ||
                t('common.unknown')}
            </span>
            {account.username ? <span className="text-slate-500">@{account.username}</span> : null}
            {account.is_primary ? (
              <Badge variant="primary">{t('users.detail.primary')}</Badge>
            ) : null}
          </li>
        ))}
      </ul>
    </Card>
  );
}
