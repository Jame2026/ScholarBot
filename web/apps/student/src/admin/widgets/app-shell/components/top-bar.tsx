import { StatusBadge } from '@admin/shared/components/status-badge';
import { LocaleMenu } from './locale-menu';
import { SignOutButton } from './sign-out-button';
import { getTranslator } from '@admin/i18n/request';
import type { SessionPayload } from '@admin/server/session-cookie';

export interface TopBarProps {
  session: SessionPayload;
}

/**
 * Top bar: current identity and the role the gate enforced.
 *
 * The role is shown explicitly because every sensitive action depends on it — a
 * support user must be able to see why the refund button is not offered.
 */
export async function TopBar({ session }: TopBarProps) {
  const t = await getTranslator();
  return (
    <div className="admin-topbar items-center justify-between gap-4 border-b border-border bg-surface-muted px-4 sm:px-6">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-foreground">{session.displayName}</p>
        <p className="truncate text-xs text-foreground-muted">
          {t('common.signedInAs')} · {session.userPublicId}
        </p>
      </div>
      <div className="flex items-center gap-3">
        <StatusBadge status={session.role} area="roles" label={t(`roles.${session.role}`)} />
        <LocaleMenu />
        <SignOutButton />
      </div>
    </div>
  );
}
