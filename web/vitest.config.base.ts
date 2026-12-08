/**
 * Shared Vitest test options for Node-environment packages with no DOM and no
 * coverage config of their own. Packages whose tests need jsdom or coverage
 * keep their own `vitest.config.ts`.
 */
export const nodeTestConfig = {
  environment: 'node',
  globals: true,
  include: ['src/**/*.test.ts'],
} as const
