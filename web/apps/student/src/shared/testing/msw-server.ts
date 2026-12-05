import { setupServer } from 'msw/node'

import { handlers } from './msw-handlers'

/**
 * MSW server for Vitest.
 *
 * Started inside the test file that needs it (rather than globally) so tests that
 * never touch the network do not pay for an interceptor.
 */
export const mswServer = setupServer(...handlers)
