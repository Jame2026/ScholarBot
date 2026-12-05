'use client';

import { Button } from '@scholarbot/ui';

import { useTranslate } from '@/i18n/locale-provider';
import { refreshIngestionRunAction } from '../actions/refresh-ingestion-run-action';
import { useActionRunner } from '@/shared/hooks/use-action-runner';

export interface RefreshIngestionButtonProps {
  runId: string;
}

/**
 * Re-reads a run that the worker may still be writing.
 *
 * A run is live while `running`, so operators get an explicit refresh instead of a
 * polling client. It goes through a Server Action to keep the same auth/CSRF path
 * and to invalidate the cached list at the same time.
 */
export function RefreshIngestionButton({ runId }: RefreshIngestionButtonProps) {
  const t = useTranslate();
  const { pending, run } = useActionRunner();

  return (
    <Button
      variant="secondary"
      size="sm"
      loading={pending}
      onClick={() => {
        void run((csrfToken) => refreshIngestionRunAction({ runId, csrfToken }), {
          successTitle: t('common.refresh'),
        });
      }}
    >
      {t('common.refresh')}
    </Button>
  );
}
