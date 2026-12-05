/**
 * Import rules shared by both Next.js apps (FRONTEND_ARCHITECTURE.md §3, §5).
 *
 * - A feature or widget is consumed only through its `index.ts`: a route, a widget or
 *   shared code may import `@/features/lessons`, never `@/features/lessons/components/x`.
 *   Code inside a feature or widget reaches its own files relatively, so the deep-import
 *   ban applies everywhere *outside* that layer folder.
 * - Only `@scholarbot/ui` imports `@base-ui/react`.
 * - Workspace packages are consumed through their declared entry points only.
 *
 * `no-restricted-imports` does not merge across config blocks (a later block replaces
 * the option), so each block below repeats the package-level restrictions.
 *
 * This is the mechanically enforceable subset of the layering rules. The full
 * direction check (`app → widgets → features → shared`) lives in `boundaries.mjs`,
 * which still targets a pre-v7 `eslint-plugin-boundaries` API and is not wired yet.
 */

const packagePaths = [
  {
    name: '@base-ui/react',
    message:
      'Import wrapped components from @scholarbot/ui, never @base-ui/react directly (FRONTEND_ARCHITECTURE.md §5).',
  },
];

const packagePatterns = [
  {
    // `paths` only matches the bare specifier; subpath imports need a pattern.
    group: ['@base-ui/react/*'],
    message:
      'Import wrapped components from @scholarbot/ui, never @base-ui/react directly (FRONTEND_ARCHITECTURE.md §5).',
  },
  {
    group: ['@scholarbot/*/src/*', '@scholarbot/*/src'],
    message: 'Import from the package entry point; deep imports are not part of the contract.',
  },
];

const deepFeature = {
  group: ['@/features/*/**'],
  message:
    "Import a feature through its index (`@/features/<name>`); its internals are private (FRONTEND_ARCHITECTURE.md §3).",
};

const deepWidget = {
  group: ['@/widgets/*/**'],
  message:
    "Import a widget through its index (`@/widgets/<name>`); its internals are private (FRONTEND_ARCHITECTURE.md §3).",
};

const restrict = (patterns) => [
  'error',
  { paths: packagePaths, patterns: [...packagePatterns, ...patterns] },
];

/** Flat-config blocks; spread them into an app's `eslint.config.mjs` after `nextVitals`. */
export const appImportRules = [
  {
    files: ['src/**/*.{ts,tsx}'],
    rules: { 'no-restricted-imports': restrict([deepFeature, deepWidget]) },
  },
  {
    // Inside a feature: its own files may use the alias; widgets stay off-limits deep.
    files: ['src/features/**/*.{ts,tsx}'],
    rules: { 'no-restricted-imports': restrict([deepWidget]) },
  },
  {
    // Inside a widget: its own files may use the alias; features only via their index.
    files: ['src/widgets/**/*.{ts,tsx}'],
    rules: { 'no-restricted-imports': restrict([deepFeature]) },
  },
];

export default appImportRules;
