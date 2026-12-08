import Link from 'next/link';

import type { AuditLog } from '@scholarbot/api-client';

import type { AdminLocale, Translate } from '@admin/i18n/messages';
import { Panel } from '@admin/shared/components/panel';
import { ADMIN_ROUTES } from '@admin/shared/constants/routes';
import { describeAuditChange } from '@admin/shared/lib/audit';
import { formatCalendarDateTime } from '@admin/shared/lib/format';

export function RecentAuditCard({
  entries,
  t,
  locale,
}: {
  entries: AuditLog[];
  t: Translate;
  locale: AdminLocale;
}) {
  return (
    <Panel
      title={t('ui.dashboard.recentAudit')}
      action={
        <Link href={ADMIN_ROUTES.auditLog} className="text-sm font-semibold text-brand-600 hover:underline">
          {t('ui.dashboard.viewAll')}
        </Link>
      }
    >
      {entries.length === 0 ? (
        <p className="text-sm text-foreground-muted">{t('ui.dashboard.noAudit')}</p>
      ) : (
        <ol className="flex flex-col gap-4">
          {entries.map((entry) => {
            const { reason } = describeAuditChange(entry.metadata);
            return (
              <li key={entry.id} className="flex flex-col gap-0.5 border-s-2 border-brand-200 ps-3">
                <span className="font-mono text-xs font-bold text-brand-600">{entry.action}</span>
                <span className="truncate font-mono text-xs text-foreground-muted">
                  {entry.subject_type} · {entry.subject_id}
                </span>
                {reason ? <span className="text-sm text-foreground">{reason}</span> : null}
                <time className="text-xs text-foreground-muted" dateTime={entry.created_at}>
                  {formatCalendarDateTime(entry.created_at, locale)}
                </time>
              </li>
            );
          })}
        </ol>
      )}
    </Panel>
  );
}
