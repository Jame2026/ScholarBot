'use client'

import { useState } from 'react'

import { useTranslations } from 'next-intl'

import { useRouter } from '@/i18n/navigation'

import { ADMIN_ZONE_PATH, adminLandingPath } from '../lib/sign-in-destination'
import { passwordLoginSchema, type PasswordLoginInput } from '../schemas/password-login-schema'

const ERROR_KEYS: Readonly<Record<string, string>> = {
  unauthorized: 'auth.password.invalid',
  validation_failed: 'auth.password.invalid',
  rate_limited: 'errors.codes.rateLimited',
  invalid_credentials: 'auth.password.invalid',
}

interface PasswordSignInFormProps {
  /** Where the visitor was headed; staff return to it inside the admin zone. */
  readonly next?: string | null
}

function errorCodeOf(body: unknown): string {
  if (!body || typeof body !== 'object') return ''
  const record = body as { code?: unknown; error?: { code?: unknown } }
  const code = record.error?.code ?? record.code
  return typeof code === 'string' ? code : ''
}

async function postJson(url: string, data: PasswordLoginInput): Promise<Response> {
  return fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify(data),
  })
}

/**
 * Web sign-in with an email or phone number and a password, for every role:
 * students land in the app, staff are signed in to the admin zone at `/admin`.
 */
export function PasswordSignInForm({ next = null }: PasswordSignInFormProps) {
  const t = useTranslations()
  const router = useRouter()
  const [login, setLogin] = useState('')
  const [password, setPassword] = useState('')
  const [errorKey, setErrorKey] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const submit = async () => {
    const parsed = passwordLoginSchema.safeParse({ login, password })
    if (!parsed.success) {
      setErrorKey('auth.password.invalid')
      return
    }
    setErrorKey(null)
    setSubmitting(true)
    try {
      const response = await postJson('/api/auth/login', parsed.data)
      const body: unknown = await response.json().catch(() => null)
      if (!response.ok) {
        setErrorKey(ERROR_KEYS[errorCodeOf(body)] ?? 'errors.codes.unknown')
        return
      }
      const destination = (body as { data?: { destination?: string } } | null)?.data?.destination
      if (destination !== 'admin') {
        router.replace('/lessons')
        router.refresh()
        return
      }
      const admin = await postJson(ADMIN_ZONE_PATH + '/api/auth/login', parsed.data)
      if (!admin.ok) {
        const adminBody: unknown = await admin.json().catch(() => null)
        setErrorKey(ERROR_KEYS[errorCodeOf(adminBody)] ?? 'errors.codes.unknown')
        return
      }
      // A different zone: a full navigation, not a client-side route change.
      window.location.assign(adminLandingPath(next))
    } catch {
      setErrorKey('errors.codes.networkError')
    } finally {
      setSubmitting(false)
    }
  }

  const inputClass =
    'min-h-12 w-full rounded-2xl border border-border bg-surface-raised px-4 text-base text-foreground placeholder:text-foreground-muted focus-visible:outline-2 focus-visible:outline-brand-600'

  return (
    <form
      method="post"
      noValidate
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
    >
      <h2 className="font-semibold leading-relaxed">{t('auth.password.title')}</h2>
      {errorKey ? (
        <p role="alert" className="rounded-2xl bg-danger-container p-3 text-sm text-danger-600">
          {t(errorKey)}
        </p>
      ) : null}
      <div className="space-y-1">
        <label htmlFor="login" className="text-sm font-medium">
          {t('auth.password.login')}
        </label>
        <input
          id="login"
          name="login"
          type="text"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          value={login}
          onChange={(event) => setLogin(event.target.value)}
          className={inputClass}
        />
      </div>
      <div className="space-y-1">
        <label htmlFor="password" className="text-sm font-medium">
          {t('auth.password.password')}
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className={inputClass}
        />
      </div>
      <button
        type="submit"
        disabled={submitting}
        className="flex min-h-12 w-full items-center justify-center rounded-full bg-brand-600 px-5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-70"
      >
        {submitting ? t('common.loading') : t('auth.password.submit')}
      </button>
    </form>
  )
}
