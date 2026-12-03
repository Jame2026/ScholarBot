import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { SidebarNav } from '@/components/SidebarNav';
import { TopBar } from '@/components/TopBar';
import { requireStaff } from '@/lib/session';
import { UnauthenticatedError } from '@/lib/session';

export const metadata: Metadata = {
  title: { default: 'Overview', template: '%s · ScholarBot back office' },
};

/**
 * Authenticated dashboard shell.
 *
 * The proxy already redirects anonymous requests, but the layout re-checks the
 * session (FRONTEND_ARCHITECTURE §6: guards improve UX, they are not the security
 * boundary — the backend and each action authorize). Rendering the shell only for
 * a verified staff session also means no personalized chrome is ever cached for an
 * anonymous request.
 */
export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  let session;
  try {
    session = await requireStaff();
  } catch (error) {
    if (error instanceof UnauthenticatedError) {
      redirect('/login?expired=1');
    }
    throw error;
  }

  return (
    <div className="admin-layout bg-slate-100">
      <SidebarNav />
      <TopBar session={session} />
      <main className="admin-main px-4 py-6 sm:px-6">
        <div className="mx-auto max-w-7xl">{children}</div>
      </main>
    </div>
  );
}
