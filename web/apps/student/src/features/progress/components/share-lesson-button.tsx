'use client'

import { ShareIcon } from '@/shared/components/icons'
import { openTelegramLink } from '@/shared/lib/telegram-env'

import { telegramShareUrl } from '../lib/progress-helpers'

export interface Props {
  readonly url: string
  readonly text: string
  readonly label: string
}

/** Opens Telegram's share sheet for a lesson link (in-app inside the Mini App). */
export function ShareLessonButton({ url, text, label }: Props) {
  const href = telegramShareUrl(url, text)

  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer noopener"
      onClick={(event) => {
        if (openTelegramLink(href)) event.preventDefault()
      }}
      className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-brand-600 px-6 text-sm font-semibold text-white hover:bg-brand-700"
    >
      <ShareIcon size={18} />
      {label}
    </a>
  )
}
