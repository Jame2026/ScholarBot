import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';

import { displayUserName, getUser, RoleManager, UserProfileCard } from '@/features/users';
import { getAdminLocale, getTranslator } from '@/i18n/request';
import { requireStaff } from '@/server/session';
import { Panel } from '@/shared/components/panel';
import { StatusBadge } from '@/shared/components/status-badge';
import { ADMIN_ROUTES } from '@/shared/constants/routes';
import { can } from '@/shared/lib/permissions';
import { PageHeader } from '@/widgets/page-header';

export const metadata: Metadata = { title: 'User' };

/** One user: profile, and (for admins) staff-role management with audited reasons. */
export default async function UserDetailPage({ params }: { params: Promise<{ userId: string }> }) {
  const { userId } = await params;
  const session = await requireStaff();
  const locale = await getAdminLocale();
  const t = await getTranslator();
  const user = await getUser(decodeURIComponent(userId));
  if (!user) {
    notFound();
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={displayUserName(user)}
        description={user.public_id}
        breadcrumb={
          <Link href={ADMIN_ROUTES.users} className="hover:underline">
            {t('users.title')}
          </Link>
        }
        actions={<StatusBadge area="ui" status={user.status} />}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <UserProfileCard user={user} t={t} locale={locale} />
        </div>
        <div className="lg:col-span-5">
          <Panel title={t('ui.users.manageRoles')}>
            {can(session.role, 'manage_users') ? (
              <>
                <p className="mb-2 text-xs text-foreground-muted">{t('ui.users.manageRolesHint')}</p>
                <RoleManager userId={user.public_id} roles={user.roles ?? [user.role]} />
              </>
            ) : (
              <p className="text-sm text-foreground-muted">{t('common.readOnlyRole')}</p>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}
