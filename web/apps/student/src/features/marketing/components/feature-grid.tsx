import { getTranslations } from 'next-intl/server'

/**
 * Landing feature grid.
 *
 * Each item is a catalog key pair, so the marketing copy can be edited without
 * touching layout code. The accent bar is decorative (`aria-hidden`).
 */
const FEATURES = [
  { title: 'lessonsTitle', body: 'lessonsBody' },
  { title: 'tutorTitle', body: 'tutorBody' },
  { title: 'priceTitle', body: 'priceBody' },
  { title: 'offlineTitle', body: 'offlineBody' },
  { title: 'safeTitle', body: 'safeBody' },
] as const

export async function FeatureGrid() {
  const t = await getTranslations('marketing.features')

  return (
    <section className="mx-auto w-full max-w-5xl px-4 pb-12">
      <h2 className="text-xl font-semibold leading-relaxed">{t('title')}</h2>
      <p className="mt-1 max-w-prose text-sm leading-relaxed text-foreground-muted">
        {t('subtitle')}
      </p>
      <ul className="mt-6 grid gap-4 sm:grid-cols-2">
        {FEATURES.map((feature) => (
          <li key={feature.title} className="rounded-2xl border border-border p-4">
            <span aria-hidden className="mb-2 inline-block h-2 w-10 rounded-full bg-brand-500" />
            <h3 className="text-base font-semibold leading-relaxed">{t(feature.title)}</h3>
            <p className="mt-1 text-sm leading-relaxed text-foreground-muted">
              {t(feature.body)}
            </p>
          </li>
        ))}
      </ul>
    </section>
  )
}
