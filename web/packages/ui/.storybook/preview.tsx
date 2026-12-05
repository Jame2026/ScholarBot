import type { Decorator, Preview } from '@storybook/react-vite'

import '../src/styles/index.css'

/**
 * Storybook preview.
 *
 * The design tokens come from `src/styles/index.css`, so stories render with the same
 * Khmer line-height, safe-area variables, and dark theme as the apps.
 *
 * The global `theme` toolbar switches between the light and dark token sets by
 * toggling `data-theme`; the `locale` toolbar toggles `lang` so Khmer stories are
 * measured with the real Khmer font stack.
 */

/** Apply the selected theme/locale to the story canvas. */
const withThemeAndLocale: Decorator = (Story, context) => {
  const theme = context.globals.theme as string | undefined
  const locale = context.globals.locale as string | undefined

  if (typeof document !== 'undefined') {
    if (theme === 'dark' || theme === 'light') {
      document.documentElement.setAttribute('data-theme', theme)
    } else {
      document.documentElement.removeAttribute('data-theme')
    }
    document.documentElement.setAttribute('lang', locale ?? 'km')
  }

  return (
    <div className={locale === 'km' ? 'font-khmer' : undefined}>
      <Story />
    </div>
  )
}

const preview: Preview = {
  decorators: [withThemeAndLocale],
  globalTypes: {
    theme: {
      description: 'Design-token theme',
      toolbar: {
        title: 'Theme',
        icon: 'mirror',
        items: [
          { value: 'light', title: 'Light' },
          { value: 'dark', title: 'Dark' },
          { value: 'system', title: 'System' },
        ],
        dynamicTitle: true,
      },
    },
    locale: {
      description: 'Content locale (affects the Khmer font stack)',
      toolbar: {
        title: 'Locale',
        icon: 'globe',
        items: [
          { value: 'km', title: 'ខ្មែរ' },
          { value: 'en', title: 'English' },
        ],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: {
    theme: 'light',
    locale: 'km',
  },
  parameters: {
    // Mobile-first: stories are reviewed at a 390px viewport by default.
    viewport: {
      defaultViewport: 'mobile',
    },
    backgrounds: { disable: true },
    controls: { matchers: { color: /(background|color)$/i, date: /Date$/i } },
    a11y: { test: 'todo' },
    docs: { toc: true },
  },
}

export default preview
