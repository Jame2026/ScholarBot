import { createApiClient } from '@scholarbot/api-client'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { mswServer } from './msw-server'
import { TEST_API_BASE, orderFixture, planFixture, progressFixture } from './msw-handlers'

/**
 * Contract test between the shared API client and the MSW fixtures: the `{ data }`
 * envelope is unwrapped and backend field names survive, so a contract change
 * breaks here instead of drifting silently.
 */
describe('api-client ↔ msw contract', () => {
  beforeAll(() => mswServer.listen({ onUnhandledRequest: 'error' }))
  afterAll(() => mswServer.close())

  function client() {
    return createApiClient({ baseUrl: TEST_API_BASE })
  }

  it('unwraps the plan list envelope with integer minor units', async () => {
    const plans = await client().plans.list()

    expect(plans).toHaveLength(1)
    expect(plans[0]?.id).toBe(planFixture.id)
    expect(plans[0]?.prices[0]?.amount_minor).toBe(300)
  })

  it('reads an order status for checkout polling', async () => {
    const order = await client().orders.get(orderFixture.order_public_id)

    expect(order.status).toBe('awaiting_payment')
    expect(order.order_public_id).toBe(orderFixture.order_public_id)
  })

  it('reads own progress with the completed lesson ids', async () => {
    const progress = await client().me.progress()

    expect(progress).toEqual(progressFixture)
  })
})
