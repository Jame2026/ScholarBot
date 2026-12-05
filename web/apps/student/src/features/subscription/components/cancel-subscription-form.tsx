'use client'

import { useTransition } from 'react'

import { useTranslations } from 'next-intl'

import { Button, useToast } from '@scholarbot/ui'

import { cancelSubscriptionAction } from '../actions/cancel-subscription-action'

export interface Props {
  readonly locale: string
}

/**
 * Cancel-at-period-end control.
 *
 * The backend performs the state transition and writes `subscription_events`
 * (CONVENTIONS.md §6); this form only requests it and reports the outcome.
 */
export function CancelSubscriptionForm({ locale }: Props) {
  const t = useTranslations('subscription')
  const errors = useTranslations('errors.codes')
  const { toast } = useToast()
  const [isPending, startTransition] = useTransition()

  const submit = () => {
    startTransition(async () => {
      const formData = new FormData()
      formData.set('locale', locale)

      const result = await cancelSubscriptionAction(formData)

      if (!result.ok) {
        toast({ title: errors('unknown'), variant: 'danger' })
        return
      }

      toast({ title: t('cancel.success'), variant: 'success' })
    })
  }

  return (
    <Button variant="secondary" size="sm" loading={isPending} onClick={submit}>
      {t('cancel.button')}
    </Button>
  )
}
