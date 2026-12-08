'use client';

import { useTranslate } from '@admin/i18n/locale-provider';
import { ConfirmReasonDialog } from '@admin/shared/components/confirm-reason-dialog';
import { labelKeyForRole } from '@admin/shared/lib/status';
import { changeRoleAction } from '../actions/change-role-action';
import { ASSIGNABLE_ROLES, USER_REASON_MIN_LENGTH } from '../schemas/user-schemas';

export interface RoleManagerProps {
  userId: string;
  roles: readonly string[];
}

/** One grant or revoke control per staff role, each behind a reason dialog. */
export function RoleManager({ userId, roles }: RoleManagerProps) {
  const t = useTranslate();
  return (
    <ul className="flex flex-col divide-y divide-border">
      {ASSIGNABLE_ROLES.map((role) => {
        const held = roles.includes(role);
        const label = t(labelKeyForRole(role));
        return (
          <li key={role} className="flex items-center justify-between gap-3 py-3">
            <span className="text-sm font-semibold text-foreground">{label}</span>
            <ConfirmReasonDialog
              triggerLabel={held ? t('ui.users.revoke') : t('ui.users.grant')}
              triggerVariant={held ? 'danger' : 'secondary'}
              title={t(held ? 'ui.users.revokeTitle' : 'ui.users.grantTitle', { role: label })}
              description={t('ui.users.manageRolesHint')}
              reasonLabel={t('common.reason')}
              minLength={USER_REASON_MIN_LENGTH}
              confirmLabel={t(held ? 'ui.users.revokeRole' : 'ui.users.grantRole', { role: label })}
              cancelLabel={t('common.cancel')}
              successMessage={t('ui.users.roleUpdated')}
              onConfirm={({ reason }, csrfToken) =>
                changeRoleAction({ userId, role, grant: !held, reason, csrfToken })
              }
            />
          </li>
        );
      })}
    </ul>
  );
}
