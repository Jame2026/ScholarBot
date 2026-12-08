import type { Metadata } from 'next';

import { AppShell } from '@admin/widgets/app-shell';

export const metadata: Metadata = {
  title: { default: 'Overview', template: '%s · ScholarBot back office' },
};

/**
 * Authenticated dashboard route group.
 *
 * The layout stays thin on purpose: its only job is to mount the shell widget,
 * which owns the sidebar, the top bar and the staff role gate. Anything a
 * dashboard page needs to share belongs in `widgets/` or `features/`, not here.
 */
export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
