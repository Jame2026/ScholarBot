/**
 * Primitive layer: thin, styled wrappers over Base UI (`FRONTEND_ARCHITECTURE.md` §5).
 *
 * One folder per primitive, each exporting the component, its props/types, a
 * Storybook story, and a test. Nothing here imports another layer, so a Base UI
 * upgrade is fixed in this folder and nowhere else.
 */
export * from './accordion'
export * from './badge'
export * from './button'
export * from './card'
export * from './checkbox'
export * from './dialog'
export * from './field'
export * from './icon-button'
export * from './input'
export * from './menu'
export * from './popover'
export * from './select'
export * from './skeleton'
export * from './spinner'
export * from './switch'
export * from './tabs'
export * from './textarea'
export * from './toast'
export * from './tooltip'
