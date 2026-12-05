/**
 * KPI stat grid for the overview dashboard.
 *
 * A widget, not a feature: it composes counts from several admin surfaces, so
 * putting it in one feature would force a cross-feature import.
 */
export { StatCard, type StatCardProps } from './components/stat-card'
export { StatGrid, type StatGridProps } from './components/stat-grid'
export { getOverviewCounts, type OverviewCounts } from './queries/overview-counts'
