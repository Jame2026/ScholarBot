/**
 * Pattern layer: composites assembled from primitives.
 *
 * A pattern owns layout and composition (a data table, an empty state, sanitized
 * Markdown) but no Base UI behaviour of its own; it reuses the primitive layer
 * instead of styling raw library parts.
 */
export * from './data-table'
export * from './empty-state'
export * from './markdown'
