/**
 * Shared ESLint flat-config fragment for library packages.
 *
 * Apps use `eslint-config-next` through the workspace root config; packages use
 * this stricter TypeScript-only variant because they have no React/Next runtime
 * concerns. Both enforce the rules from CONVENTIONS.md §2 and §15.
 */
export const libraryRules = {
  'no-console': ['warn', { allow: ['warn', 'error'] }],
  eqeqeq: ['error', 'smart'],
  'no-restricted-imports': [
    'error',
    {
      paths: [
        {
          name: '@base-ui/react',
          message: 'Import wrapped components from @scholarbot/ui instead of @base-ui/react directly.',
        },
      ],
      patterns: ['@scholarbot/*/src/*', '@scholarbot/*/*'],
    },
  ],
}

export const libraryIgnores = [
  '**/node_modules/**',
  '**/dist/**',
  '**/coverage/**',
  '**/storybook-static/**',
  '**/*.d.ts',
]

export default { libraryRules, libraryIgnores }
