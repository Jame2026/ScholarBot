import type { AdminUser } from '@scholarbot/api-client';

import type { AdminLocale, Translate } from '@admin/i18n/messages';
import { DetailGrid } from '@admin/shared/components/detail-grid';
import { Panel } from '@admin/shared/components/panel';
import { StatusBadge } from '@admin/shared/components/status-badge';
import { formatCalendarDateTime } from '@admin/shared/lib/format';
import { RoleChips } from './role-chips';

export interface UserProfileCardProps {
  user: AdminUser;
  t: Translate;
  locale: AdminLocale;
}

export function UserProfileCard({ user, t, locale }: UserProfileCardProps) {
  return (
    <Panel title={t('ui.users.profile')}>
      <DetailGrid
        fields={[
          { label: 'ID', value: <code className="font-mono text-xs">{user.public_id}</code> },
          { label: t('common.status'), value: <StatusBadge area="ui" status={user.status} /> },
          { label: t('ui.users.roles'), value: <RoleChips roles={user.roles ?? [user.role]} t={t} /> },
          { label: t('ui.users.grade'), value: user.grade_id ? `#${user.grade_id}` : t('common.none') },
          { label: t('ui.users.locale'), value: user.locale },
          {
            label: t('ui.users.lastSeen'),
            value: user.last_seen_at ? formatCalendarDateTime(user.last_seen_at, locale) : t('common.none'),
          },
          { label: t('ui.users.joined'), value: formatCalendarDateTime(user.created_at, locale) },
        ]}
      />
    </Panel>
  );
}
