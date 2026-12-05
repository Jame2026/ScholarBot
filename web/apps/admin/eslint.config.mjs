import nextVitals from 'eslint-config-next/core-web-vitals';
import { appImportRules } from '@scholarbot/config/app-imports';

/**
 * Admin dashboard lint configuration.
 *
 * `e2e/**` holds Playwright specs, which are Node programs rather than React
 * components. Playwright's fixture API passes a callback named `use`, which the
 * React hooks rules misread as a hook call; disabling those two rules for that
 * directory is correct rather than renaming Playwright's own API.
 *
 * Application code lives under `src/`, so the per-file overrides point there.
 */
const config = [
  ...nextVitals,
  {
    ignores: [
      '**/node_modules/**',
      '**/.next/**',
      '**/coverage/**',
      '**/playwright-report/**',
      '**/test-results/**',
      '**/next-env.d.ts',
    ],
  },
  ...appImportRules,
  {
    files: ['e2e/**/*.ts'],
    rules: {
      'react-hooks/rules-of-hooks': 'off',
      'react-hooks/exhaustive-deps': 'off',
    },
  },
];

export default config;
