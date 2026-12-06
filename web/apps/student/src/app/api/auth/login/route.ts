import { NextRequest } from 'next/server'

import { passwordLoginSchema } from '@/features/auth'
import { errorResponse, errorResponseFrom, okResponse } from '@/server/http'
import { signInWithPassword } from '@/server/sign-in'

/** Web sign-in for every role: students get the session cookie, staff are told to continue to `/admin`. */
export async function POST(request: NextRequest): Promise<Response> {
  let payload: unknown
  try {
    payload = await request.json()
  } catch {
    return errorResponse('validation_failed', 400, 'errors.codes.validationError')
  }

  const parsed = passwordLoginSchema.safeParse(payload)
  if (!parsed.success) {
    return errorResponse('validation_failed', 422, 'errors.codes.validationError')
  }

  try {
    return okResponse(await signInWithPassword(parsed.data.login, parsed.data.password))
  } catch (error) {
    return errorResponseFrom(error)
  }
}
