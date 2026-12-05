/**
 * Shared PostCSS setup for Tailwind CSS v4.
 *
 * Tailwind v4 is CSS-first: tokens live in `@theme` blocks inside
 * `packages/ui/src/styles.css`, and no JS config file is required. Both apps
 * import this factory so plugin configuration can never drift between them.
 *
 * The plugin is named **by string** rather than imported. Next resolves plugin
 * names relative to the config file that loads this factory (each app's
 * `postcss.config.mjs`), and the apps declare `@tailwindcss/postcss`
 * themselves. Importing it here instead would force this tooling package to
 * carry a runtime PostCSS dependency purely to re-export one call, and under
 * pnpm's strict layout an undeclared dependency is not resolvable from
 * `packages/config/node_modules` at all.
 */

/** Shape of a PostCSS config accepted by Next's loader. */
export interface PostcssConfig {
  plugins: Record<string, Record<string, unknown>>
}

/**
 * Build the shared PostCSS config.
 *
 * @returns a PostCSS config whose Tailwind plugin is resolved by the consuming app.
 */
export function createPostcssConfig(): PostcssConfig {
  return {
    plugins: {
      '@tailwindcss/postcss': {},
    },
  }
}

export default createPostcssConfig
