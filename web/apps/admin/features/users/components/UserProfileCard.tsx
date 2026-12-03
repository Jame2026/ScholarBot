import { Card } from '@scholarbot/ui';

import { DateTimeText } from '@/components/DateTimeText';
import { DetailGrid } from '@/components/DetailGrid';
import { StatusBadge } from '@/components/StatusBadge';
import type { AdminUser } from '@/features/users/types';
import { displayUserName } from '@/features/users/types';
import { getTranslator } from '@/lib/i18n';
import { labelKeyForRole } from '@/lib/status';

export interface UserProfileCardProps {
  user: AdminUser;
}

/** Profile summary on the user detail page. */
export async function UserProfileCard({ user }: UserProfileCardProps) {
  const t = await getTranslator();
  return (
    <Card title={t('users.detail.profile')}>
      <DetailGrid
        fields={[
          { label: t('users.columns.name'), value: displayUserName(user) },
          {
            label: t('users.columns.publicId'),
            value: <code className="admin-break-anywhere text-xs">{user.public_id}</code>,
          },
          { label: t('users.columns.role'), value: t(labelKeyForRole(user.role)) },
          { label: t('users.columns.status'), value: <StatusBadge area="users" status={user.status} /> },
          { label: t('users.detail.language'), value: user.language === 'km' ? 'ខ្មែរ' : 'English' },
          {
            label: t('users.columns.grade'),
            value: user.grade_id ?? t('users.detail.gradeUnset'),
          },
          {
            label: t('users.detail.telegramId'),
            value: user.telegram_id ?? t('common.none'),
          },
          {
            label: t('users.columns.telegramUsername'),
            value: user.telegram_username ? `@${user.telegram_username}` : t('common.none'),
          },
          {
            label: t('users.columns.lastSeen'),
            value: <DateTimeText value={user.last_seen_at} fallback={t('common.none')} />,
          },
          { label: t('common.createdAt'), value: <DateTimeText value={user.created_at} /> },
          { label: t('common.updatedAt'), value: <DateTimeText value={user.updated_at} /> },
        ]}
      />
    </Card>
  );
}
