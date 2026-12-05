/**
 * Recent activity widget for the overview dashboard.
 *
 * Combines order and ingestion data on one screen, so it cannot live inside either
 * feature (a feature never imports another feature — FRONTEND_ARCHITECTURE §4).
 */
export { RecentActivity, type RecentActivityProps } from './components/recent-activity'
export { getRecentActivity } from './queries/recent-activity'
export { RECENT_ACTIVITY_LIMIT, type AdminOrder, type IngestionRun, type RecentActivity as RecentActivityData } from './types'
