import { render, screen } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import { describe, expect, it, vi } from 'vitest'

import { QuotaBanner } from './quota-banner'

/**
 * Quota display is the student-visible half of entitlement enforcement, so it is
 * asserted directly: the numbers come from `/me`, and the upgrade path appears
 * exactly when the allowance is spent.
 */
vi.mock('@scholarbot/ui', () => ({
  cn: (...values: Array<string | false | null | undefined>) => values.filter(Boolean).join(' '),
}))

vi.mock('@/shared/components/app-link', () => ({
  AppLink: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}))

const MESSAGES = {
  tutor: {
    quota: {
      label: 'ចំនួនសំណួរ',
      remaining: '{remaining} ក្នុង {limit} សំណួរ',
      exhausted: 'អស់ចំនួនកំណត់',
      upgrade: 'ដំឡើងគម្រោង',
    },
  },
}

function renderBanner(quota: { used: number; limit: number }) {
  return render(
    <NextIntlClientProvider locale="km" messages={MESSAGES} timeZone="Asia/Phnom_Penh">
      <QuotaBanner locale="km" quota={quota} />
    </NextIntlClientProvider>,
  )
}

describe('QuotaBanner', () => {
  it('shows the remaining questions out of the plan limit', () => {
    const { container } = renderBanner({ used: 3, limit: 10 })

    expect(screen.getByText('7 ក្នុង 10 សំណួរ')).toBeInTheDocument()
    expect(screen.queryByText('អស់ចំនួនកំណត់')).not.toBeInTheDocument()
    expect(container.querySelector('[data-quota-exhausted]')).toHaveAttribute('data-quota-exhausted', 'false')
  })

  it('hides itself when the plan has no daily limit', () => {
    const { container } = renderBanner({ used: 0, limit: 0 })

    expect(container).toBeEmptyDOMElement()
  })

  it('offers the upgrade path when the daily quota is exhausted', () => {
    renderBanner({ used: 10, limit: 10 })

    const link = screen.getByRole('link', { name: 'ដំឡើងគម្រោង' })
    expect(link).toHaveAttribute('href', '/km/subscription')
    expect(screen.getByText('អស់ចំនួនកំណត់')).toBeInTheDocument()
  })

  it('never renders a negative remaining count if usage exceeds the limit', () => {
    const { container } = renderBanner({ used: 12, limit: 10 })

    expect(container.textContent).not.toContain('-2')
    expect(screen.getByText('អស់ចំនួនកំណត់')).toBeInTheDocument()
  })
})
