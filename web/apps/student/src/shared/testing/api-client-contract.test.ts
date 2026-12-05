import { createApiClient } from '@scholarbot/api-client'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { mswServer } from './msw-server'
import { TEST_API_BASE, orderFixture, planFixture } from './msw-handlers'

/**
 * Contract test between the shared API client and the MSW fixtures.
 *
 * It proves the mocks in `msw-handlers.ts` match what `@scholarbot/api-client` expects:
 * the `{ data, meta }` envelope is unwrapped, snake_case fields survive, and
 * `amount_minor` arrives as a string (BIGINT over JSON). A backend contract change
 * therefore breaks compilation here instead of drifting silently (§14).
 */
describe('api-client ↔ msw contract', () => {
  beforeAll(() => mswServer.listen({ onUnhandledRequest: 'error' }))
  afterAll(() => mswServer.close())

  function client() {
    return createApiClient({ baseUrl: TEST_API_BASE })
  }

  it('unwraps the plan list envelope', async () => {
    const plans = await client().plans.list()

    expect(plans).toHaveLength(1)
    expect(plans[0]?.public_id).toBe(planFixture.public_id)
    expect(typeof plans[0]?.prices[0]?.amount_minor).toBe('string')
  })

  it('reads an order status for checkout polling', async () => {
    const order = await client().orders.get(orderFixture.public_id)

    expect(order.status).toBe('pending')
    expect(order.public_id).toBe(orderFixture.public_id)
  })
})
