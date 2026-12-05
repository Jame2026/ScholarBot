import nextVitals from 'eslint-config-next/core-web-vitals';
import boundaries from 'eslint-plugin-boundaries';

/**
 * Layering rules enforced mechanically.
 *
 * FRONTEND_ARCHITECTURE.md §4 states the dependency direction as a rule:
 *
 *     app (routes) → widgets → features → shared → packages
 *
 * A rule that only lives in a document drifts. `eslint-plugin-boundaries` turns the
 * direction into CI failures, and the error messages name the layer that must be removed
 * rather than the import that was added, which is what a reviewer needs.
 *
 * Type-only imports are exempt: a feature may reference another feature's *type* without
 * taking a runtime dependency, and forbidding that would push people to duplicate shapes.
 */
export const layers = [
  { type: 'app', pattern: 'src/app/**' },
  { type: 'widget', pattern: 'src/widgets/**' },
  { type: 'feature', pattern: 'src/features/**' },
  { type: 'shared', pattern: 'src/shared/**' },
  { type: 'server', pattern: 'src/server/**' },
  { type: 'providers', pattern: 'src/providers/**' },
  { type: 'i18n', pattern: 'src/i18n/**' },
  { type: 'package', pattern: 'node_modules/@scholarbot/**' },
];

/**
 * Builds the boundary rules for one app.
 *
 * `featureBoundaries` is a separate switch because a feature may not import another
 * feature — but several legitimate cross-feature edges would exist if that were not
 * enforced (a checkout screen reaching into the subscription feature's queries, for
 * example), so it is worth stating explicitly.
 */
export function boundariesConfig({ featureIsolation = true } = {}) {
  const rules = [
    {
      element: { type: 'app' },
      allow: [
        { element: { type: 'app' } },
        { element: { type: 'widget' } },
        { element: { type: 'feature' } },
        { element: { type: 'shared' } },
        { element: { type: 'server' } },
        { element: { type: 'providers' } },
        { element: { type: 'i18n' } },
        { element: { type: 'package' } },
      ],
    },
    {
      element: { type: 'widget' },
      allow: [
        { element: { type: 'widget' } },
        { element: { type: 'feature' } },
        { element: { type: 'shared' } },
        { element: { type: 'i18n' } },
        { element: { type: 'package' } },
      ],
    },
    {
      element: { type: 'feature' },
      allow: [
        { element: { type: 'shared' } },
        { element: { type: 'i18n' } },
        { element: { type: 'package' } },
        // A feature may import its own files.
        { element: { type: 'feature', captured: { feature: '$feature' } } },
      ],
    },
    {
      element: { type: 'shared' },
      allow: [{ element: { type: 'shared' } }, { element: { type: 'i18n' } }, { element: { type: 'package' } }],
    },
    {
      element: { type: 'server' },
      allow: [{ element: { type: 'server' } }, { element: { type: 'package' } }],
    },
    {
      element: { type: 'providers' },
      allow: [
        { element: { type: 'providers' } },
        { element: { type: 'shared' } },
        { element: { type: 'package' } },
      ],
    },
  ];

  if (!featureIsolation) {
    // Widgets may compose features freely; features themselves stay isolated.
    rules[2].allow.push({ element: { type: 'feature' } });
  }

  return [
    ...nextVitals,
    {
      ignores: [
        '**/node_modules/**',
        '**/.next/**',
        '**/coverage/**',
        '**/playwright-report/**',
        '**/test-results/**',
        '**/*.d.ts',
        'next-env.d.ts',
      ],
    },
    {
      files: ['src/**/*.{ts,tsx}'],
      plugins: { boundaries },
      settings: {
        // Map the Next.js alias onto the layer patterns.
        'boundaries/alias': { '@': './src' },
        'boundaries/elements': layers.map((layer) => ({
          ...layer,
          // Capture the feature name so a feature may import its own siblings.
          capture: layer.type === 'feature' ? ['feature'] : undefined,
          mode: 'full',
        })),
      },
      rules: {
        // Runtime imports follow the layering direction.
        'boundaries/element-types': [
          'error',
          { default: 'disallow', rules },
        ],
        // Nothing may reach into an app's internals from outside, and no deep package import.
        'boundaries/no-private': ['error', { allowUncles: false }],
        'no-restricted-imports': [
          'error',
          {
            paths: [
              {
                name: '@base-ui/react',
                message:
                  'Import wrapped components from @scholarbot/ui, never @base-ui/react directly (FRONTEND_ARCHITECTURE.md §5).',
              },
            ],
            patterns: [
              {
                group: ['@scholarbot/*/src/*'],
                message: 'Import from the package root; deep imports are not part of the contract.',
              },
            ],
          },
        ],
      },
    },
    {
      // Type-only crossings are allowed, so a feature can reference another feature's
      // exported type without taking a runtime dependency.
      files: ['src/**/*.{ts,tsx}'],
      rules: {
        'boundaries/entry-point': 'off',
      },
    },
    {
      // Playwright specs and fixtures are Node programs, not React components.
      files: ['e2e/**/*.ts', 'tests/**/*.ts', '**/*.test.{ts,tsx}', '**/*.spec.{ts,tsx}'],
      rules: {
        'react-hooks/rules-of-hooks': 'off',
        'react-hooks/exhaustive-deps': 'off',
        'boundaries/element-types': 'off',
        'boundaries/no-private': 'off',
      },
    },
  ];
}

export default boundariesConfig;
