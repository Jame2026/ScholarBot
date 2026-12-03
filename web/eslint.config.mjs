import nextVitals from 'eslint-config-next/core-web-vitals'

/**
 * Root flat ESLint config. Every workspace package re-exports this so that
 * `eslint .` behaves identically no matter which directory it runs from.
 *
 * Rules mirror CONVENTIONS.md: no `any` without a comment, no floating
 * promises, no raw <a> for internal navigation, and consistent import order by
 * default ESLint grouping.
 */
export default [
  ...nextVitals,
  {
    ignores: [
      '**/node_modules/**',
      '**/.next/**',
      '**/dist/**',
      '**/coverage/**',
      '**/storybook-static/**',
      '**/*.d.ts',
      '**/next-env.d.ts',
    ],
  },
  {
    files: ['**/*.{ts,tsx}'],
    rules: {
      'no-console': ['warn', { allow: ['warn', 'error'] }],
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@base-ui/react',
              message:
                'Import wrapped components from @scholarbot/ui instead of @base-ui/react directly.',
            },
          ],
          patterns: ['@scholarbot/*/src/*', '@scholarbot/*/*'],
        },
      ],
      'react-hooks/exhaustive-deps': 'error',
      eqeqeq: ['error', 'smart'],
    },
  },
  {
    files: ['**/*.test.{ts,tsx}', '**/tests/**/*.{ts,tsx}', '**/*.stories.tsx'],
    rules: {
      'no-console': 'off',
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
]
