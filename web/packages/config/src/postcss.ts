/**
 * Shared PostCSS setup for Tailwind CSS v4.
 *
 * Tailwind v4 is CSS-first: tokens live in `@theme` blocks inside
 * `packages/ui/src/styles.css`, and no JS config file is required. Both apps
 * import this factory so plugin configuration can never drift between them.
 */
import tailwindcss from '@tailwindcss/postcss'

/** @returns {import('postcss-load-config').Config} */
export function createPostcssConfig() {
  return {
    plugins: [tailwindcss()],
  }
}

export default createPostcssConfig
