import type { Translate } from '@admin/i18n/messages';
import { labelKeyForRole } from '@admin/shared/lib/status';
import { sortRoles } from '../types';

const STAFF_CHIP = 'bg-secondary-container text-on-secondary-container';
const STUDENT_CHIP = 'bg-surface-container text-foreground-muted';

/** All roles a user holds, highest first; staff roles stand out from `student`. */
export function RoleChips({ roles, t }: { roles: readonly string[]; t: Translate }) {
  return (
    <ul className="flex flex-wrap gap-1.5">
      {sortRoles(roles).map((role) => (
        <li
          key={role}
          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${role === 'student' ? STUDENT_CHIP : STAFF_CHIP}`}
        >
          {t(labelKeyForRole(role))}
        </li>
      ))}
    </ul>
  );
}
