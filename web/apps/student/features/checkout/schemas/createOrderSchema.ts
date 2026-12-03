import { z } from 'zod'

/** Validation for the plan-selection form that creates an order. */
export const createOrderSchema = z.object({
  plan_id: z.string().min(1).max(64),
  plan_price_id: z.string().min(1).max(64).optional(),
  currency: z.enum(['USD', 'KHR']).optional(),
  locale: z.string().min(2).max(8).optional(),
})

export type CreateOrderInput = z.infer<typeof createOrderSchema>
