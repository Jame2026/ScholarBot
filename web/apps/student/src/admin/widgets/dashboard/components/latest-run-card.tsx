import Link from 'next/link';

import type { IngestionRun } from '@scholarbot/api-client';

import type { AdminLocale, Translate } from '@admin/i18n/messages';
import { Panel } from '@admin/shared/components/panel';
import { StatusBadge } from '@admin/shared/components/status-badge';
import { ADMIN_ROUTES } from '@admin/shared/constants/routes';
import { formatDurationMs } from '@admin/shared/lib/audit';
import { formatCalendarDateTime } from '@admin/shared/lib/format';

export function LatestRunCard({
  run,
  t,
  locale,
}: {
  run: IngestionRun | null;
  t: Translate;
  locale: AdminLocale;
}) {
  return (
    <Panel
      title={t('ui.dashboard.latestRun')}
      action={run ? <StatusBadge area="ui" status={run.status} /> : null}
    >
      {run ? (
        <div className="flex flex-col gap-4">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <Link
              href={ADMIN_ROUTES.ingestionRun(run.id)}
              className="font-mono font-bold text-brand-600 hover:underline"
            >
              #{run.id}
            </Link>
            <span className="text-foreground-muted">{formatCalendarDateTime(run.started_at, locale)}</span>
          </div>
          <dl className="grid grid-cols-3 gap-2 text-center">
            {(
              [
                ['ui.ingestion.created', run.created],
                ['ui.ingestion.updated', run.updated],
                ['ui.ingestion.skipped', run.skipped],
              ] as const
            ).map(([key, value]) => (
              <div key={key} className="rounded-lg bg-surface-muted px-2 py-3">
                <dt className="text-xs text-foreground-muted">{t(key)}</dt>
                <dd className="font-display text-xl font-bold text-foreground">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="text-xs text-foreground-muted">
            {t('ui.ingestion.duration')}:{' '}
            <span className="font-mono text-foreground">{formatDurationMs(run.duration_ms)}</span>
          </p>
          {run.error_summary ? (
            <p className="rounded-lg bg-warning-container px-3 py-2 text-xs text-warning-600">
              {run.error_summary}
            </p>
          ) : null}
        </div>
      ) : (
        <p className="text-sm text-foreground-muted">{t('ui.dashboard.noRuns')}</p>
      )}
    </Panel>
  );
}
