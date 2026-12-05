import type { IngestionRun, IngestionRunDetail } from '@scholarbot/api-client';

/** Feature-local types for ingestion runs. */
export type { IngestionRun, IngestionRunDetail };

export const INGESTION_STATUS_OPTIONS = [
  { value: 'pending', labelKey: 'ingestion.status.pending' },
  { value: 'running', labelKey: 'ingestion.status.running' },
  { value: 'succeeded', labelKey: 'ingestion.status.succeeded' },
  { value: 'partial', labelKey: 'ingestion.status.partial' },
  { value: 'failed', labelKey: 'ingestion.status.failed' },
] as const;

/** Success ratio for the run's progress bar; `null` when nothing was processed. */
export function successRatio(run: Pick<IngestionRun, 'items_total' | 'items_succeeded'>): number | null {
  if (run.items_total <= 0) {
    return null;
  }
  return Math.min(1, Math.max(0, run.items_succeeded / run.items_total));
}

/** True while the worker may still be writing results to this run. */
export function isRunInProgress(run: Pick<IngestionRun, 'status'>): boolean {
  return run.status === 'running' || run.status === 'pending';
}
