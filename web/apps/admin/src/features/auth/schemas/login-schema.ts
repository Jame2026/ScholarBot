import { z } from 'zod';

/** Cambodian number, local (012 345 678) or international (+855 12 345 678). */
export function isPhoneNumber(value: string): boolean {
  const digits = value.replace(/[\s().+-]/g, '').replace(/^855/, '0');
  return /^0[1-9][0-9]{7,8}$/.test(digits);
}

/** An email address or a phone number, the two ways to log in. */
export function isLoginIdentifier(value: string): boolean {
  if (value.includes('@')) {
    return z.string().email().safeParse(value).success;
  }
  return isPhoneNumber(value);
}

/**
 * Login form schema.
 *
 * Shared by the client form (React Hook Form resolver) and the login Route
 * Handler, so the browser and the server validate the exact same shape. The
 * server never trusts the client copy: the handler re-parses with this schema.
 *
 * Messages are catalog keys, not English text, so the form can localize them.
 */
export const loginSchema = z.object({
  login: z
    .string()
    .trim()
    .min(1, 'validation.required')
    .max(254, 'validation.maxLength')
    .refine(isLoginIdentifier, 'validation.login'),
  password: z.string().min(1, 'validation.required').max(200, 'validation.maxLength'),
});

export type LoginFormValues = z.infer<typeof loginSchema>;

/** Response body of `POST /api/auth/login` (success and failure). */
export interface LoginResponseBody {
  ok: boolean;
  /** Machine-readable failure code, mapped to a catalog key by the form. */
  code?: string;
  /** Localized message produced server-side. */
  message?: string;
  /** Where to go after login (`next` search param, same-origin only). */
  redirectTo?: string;
}
