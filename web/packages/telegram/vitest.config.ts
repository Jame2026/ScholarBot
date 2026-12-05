import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    // `useTelegram` and the theme bridge touch `document`; jsdom is the closest
    // thing to a Mini App webview that runs in CI.
    environment: 'jsdom',
    globals: true,
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
  },
})
