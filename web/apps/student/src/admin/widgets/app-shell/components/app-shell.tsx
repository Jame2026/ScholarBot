import { redirect } from 'next/navigation';

import { UnauthenticatedError, requireStaff } from '@admin/server/session';
import { SidebarNav } from './sidebar-nav';
import { TopBar } from './top-bar';

export interface AppShellProps {
  children: React.ReactNode;
}

/**
 * Authenticated dashboard shell: sidebar + top bar + role gate.
 *
 * The proxy already redirects anonymous requests, but the shell re-checks the
 * session before rendering any personalised chrome (FRONTEND_ARCHITECTURE §6:
 * route guards improve UX; the backend and each action still authorise). Doing it
 * here rather than in each page means a new route cannot accidentally render the
 * shell for an anonymous visitor, and no personalised markup is ever produced for
 * a request without a verified staff session.
 */
export async function AppShell({ children }: AppShellProps) {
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
    <div className="admin-layout bg-surface">
      <SidebarNav staff={{ displayName: session.displayName, role: session.role }} />
      <TopBar session={session} />
      <main className="admin-main px-4 py-6 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-[90rem]">{children}</div>
      </main>
    </div>
  );
}
