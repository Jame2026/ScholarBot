import { z } from 'zod';

/**
 * Zod schemas for ingestion operations.
 *
 * Ingestion runs are started by the backend worker, never by the dashboard, so the
 * only operator action is re-reading a run that may still be in progress. That is
 * a read-refresh, not a sensitive mutation, so it needs no reason — but it still
 * goes through a Server Action so it takes the same session + CSRF checks and the
 * same revalidation path as every other mutation in the dashboard.
 */

export const refreshIngestionSchema = z.object({
  runId: z.string().min(1, 'validation.required'),
  csrfToken: z.string().min(1, 'validation.required'),
});

export type RefreshIngestionInput = z.infer<typeof refreshIngestionSchema>;
