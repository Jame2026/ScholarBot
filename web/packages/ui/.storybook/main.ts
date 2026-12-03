import type { StorybookConfig } from '@storybook/react-vite'

/**
 * Storybook configuration for `@scholarbot/ui`.
 *
 * Only the design-system package is built here: apps consume `@scholarbot/ui`
 * and never Base UI directly (FRONTEND_ARCHITECTURE.md §5.1), so this is the one
 * place wrappers are reviewed in isolation. Stories are mobile-first and include
 * Khmer copy, per §5.6.
 */
const config: StorybookConfig = {
  stories: ['../src/**/*.stories.@(ts|tsx)'],
  addons: ['@storybook/addon-docs', '@storybook/addon-a11y'],
  framework: {
    name: '@storybook/react-vite',
    options: {},
  },
  docs: {},
}

export default config
