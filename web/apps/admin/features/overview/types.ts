import type { AdminOrder, IngestionRun } from '@scholarbot/api-client';

/** Feature-local types for the overview dashboard. */
export type { AdminOrder, IngestionRun };

export interface RecentActivity {
  orders: AdminOrder[];
  runs: IngestionRun[];
}

/** How many rows the "recent activity" blocks show. */
export const RECENT_ACTIVITY_LIMIT = 5;
