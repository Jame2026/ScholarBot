import { describe, expect, it } from 'vitest'

import { getMessage, getMessages, locales, type MessageKey } from '@scholarbot/i18n'

import {
  GENERIC_ERROR_KEY,
  TIMEOUT_ERROR_KEY,
  errorKeyFromCode,
  orderStatusMessageKey,
} from './errors'

/**
 * Copy contract test.
 *
 * `RENDERED_KEYS` is typed as `MessageKey`, a compile-time dot-path union derived
 * from the shared catalog: a typo or a key that `@scholarbot/i18n` drops fails
 * `tsc`, and the runtime assertions below then prove the same key resolves to
 * non-empty copy in *both* locales (so no student sees a raw key).
 */
const RENDERED_KEYS: readonly MessageKey[] = [
  // Shell / navigation
  'common.appName',
  'common.tagline',
  'common.retry',
  'common.loading',
  'common.copied',
  'nav.mainLabel',
  'nav.lessons',
  'nav.tutor',
  'nav.subscription',
  'nav.profile',
  'nav.pricing',
  'nav.breadcrumb',
  'errors.notFound.title',
  'errors.notFound.description',
  'errors.notFound.backHome',
  'errors.boundary.title',
  'errors.boundary.description',
  'errors.boundary.retry',
  // Auth
  'auth.signIn.title',
  'auth.signIn.telegramButton',
  'auth.telegramUnavailable',
  'auth.telegramUnavailableHint',
  'auth.welcomeBack',
  'auth.signOut',
  // Marketing
  'marketing.hero.eyebrow',
  'marketing.hero.title',
  'marketing.hero.subtitle',
  'marketing.hero.cta',
  'marketing.hero.secondaryCta',
  'marketing.hero.trustNote',
  'marketing.features.title',
  'marketing.features.subtitle',
  'marketing.features.lessonsTitle',
  'marketing.features.lessonsBody',
  'marketing.features.tutorTitle',
  'marketing.features.tutorBody',
  'marketing.features.priceTitle',
  'marketing.features.priceBody',
  'marketing.features.offlineTitle',
  'marketing.features.offlineBody',
  'marketing.features.safeTitle',
  'marketing.features.safeBody',
  'marketing.howItWorks.title',
  'marketing.howItWorks.step1Title',
  'marketing.howItWorks.step1Body',
  'marketing.howItWorks.step2Title',
  'marketing.howItWorks.step2Body',
  'marketing.howItWorks.step3Title',
  'marketing.howItWorks.step3Body',
  'marketing.pricing.title',
  'marketing.pricing.subtitle',
  'marketing.pricing.popular',
  'marketing.pricing.cta',
  'marketing.pricing.noPlans',
  'marketing.footer.legal',
  'marketing.footer.copyright',
  // Legal
  'legal.terms.title',
  'legal.terms.lastUpdated',
  'legal.terms.intro',
  'legal.terms.acceptance',
  'legal.terms.aiDisclaimer',
  'legal.privacy.title',
  'legal.privacy.lastUpdated',
  'legal.privacy.intro',
  'legal.privacy.collect',
  'legal.privacy.children',
  'legal.paymentResult.title',
  'legal.paymentResult.success',
  'legal.paymentResult.failed',
  'legal.paymentResult.pending',
  'legal.paymentResult.backHome',
  'legal.paymentResult.backToApp',
  'legal.paymentResult.reference',
  // Lessons
  'lessons.title',
  'lessons.subtitle',
  'lessons.grades',
  'lessons.subjects',
  'lessons.chapters',
  'lessons.selectGrade',
  'lessons.selectSubject',
  'lessons.selectChapter',
  'lessons.lessonCount',
  'lessons.empty.title',
  'lessons.empty.description',
  'lessons.sectionKind.text',
  'lessons.sectionKind.example',
  'lessons.sectionKind.exercise',
  'lessons.sectionKind.summary',
  'lessons.reader.backToLessons',
  'lessons.reader.estimatedMinutes',
  'lessons.reader.progress',
  'lessons.reader.completed',
  'lessons.reader.largeText',
  'lessons.reader.noSections',
  // Tutor
  'tutor.title',
  'tutor.subtitle',
  'tutor.inputLabel',
  'tutor.inputPlaceholder',
  'tutor.send',
  'tutor.thinking',
  'tutor.sources',
  'tutor.history',
  'tutor.empty.title',
  'tutor.empty.description',
  'tutor.errors.failed',
  'tutor.errors.timeout',
  'tutor.errors.tooLong',
  'tutor.feedback.helpful',
  'tutor.feedback.notHelpful',
  'tutor.feedback.thanks',
  'tutor.quota.label',
  'tutor.quota.remaining',
  'tutor.quota.exhausted',
  'tutor.quota.upgrade',
  // Subscription + checkout
  'subscription.title',
  'subscription.subtitle',
  'subscription.currentPlan',
  'subscription.noSubscription',
  'subscription.noSubscriptionHint',
  'subscription.renewsOn',
  'subscription.expiresOn',
  'subscription.startedOn',
  'subscription.status.active',
  'subscription.status.grace',
  'subscription.status.expired',
  'subscription.status.cancelled',
  'subscription.cancel.button',
  'subscription.cancel.success',
  'checkout.title',
  'checkout.selectPlan',
  'checkout.total',
  'checkout.orderSummary',
  'checkout.durationDays',
  'checkout.openPaymentLink',
  'checkout.qr.title',
  'checkout.qr.hint',
  'checkout.qr.alt',
  'checkout.qr.expiresIn',
  'checkout.qr.openApp',
  'checkout.qr.copyAmount',
  'checkout.status.pending',
  'checkout.status.paid',
  'checkout.status.failed',
  'checkout.status.expired',
  'checkout.status.refunded',
  'checkout.polling',
  'checkout.pollingHint',
  'checkout.alreadyPaid',
  'checkout.secureNote',
  'checkout.success.title',
  'checkout.success.description',
  'checkout.success.cta',
  'checkout.failed.title',
  'checkout.failed.description',
  'checkout.failed.retry',
  'checkout.expired.title',
  'checkout.expired.description',
  'checkout.expired.retry',
  // Profile
  'profile.title',
  'profile.subtitle',
  'profile.language',
  'profile.languageKm',
  'profile.languageEn',
  'profile.accountSince',
  'profile.telegram.title',
  'profile.telegram.username',
  'profile.telegram.noUsername',
  'profile.preferences.title',
  'profile.progress.title',
  'profile.progress.lessonsRead',
  'profile.progress.questionsAsked',
  // Mini App
  'miniapp.unsupported.title',
  'miniapp.unsupported.description',
  'miniapp.unsupported.openTelegram',
  'miniapp.authFailed',
  'miniapp.retryAuth',
  'miniapp.mainButton.start',
  // Error codes
  'errors.codes.networkError',
  'errors.codes.serverError',
  'errors.codes.unauthorized',
  'errors.codes.forbidden',
  'errors.codes.notFound',
  'errors.codes.validationError',
  'errors.codes.rateLimited',
  'errors.codes.quotaExceeded',
  'errors.codes.paymentFailed',
  'errors.codes.orderExpired',
  'errors.codes.unknown',
]

describe('catalog copy contract', () => {
  it.each(locales)('defines every rendered key in %s', (locale) => {
    const messages = getMessages(locale)
    const missing = RENDERED_KEYS.filter((key) => {
      const value = getMessage(messages, key)
      // `getMessage` echoes the key when the path is absent.
      return value === key || value.length === 0
    })

    expect(missing).toEqual([])
  })

  it('maps every backend error code to existing copy', () => {
    const messages = getMessages('km')
    const codes = [
      'network_error',
      'timeout',
      'unauthorized',
      'token_expired',
      'forbidden',
      'not_found',
      'validation_failed',
      'invalid_request',
      'conflict',
      'quota_exceeded',
      'rate_limited',
      'upstream_error',
      'internal_error',
      'payment_failed',
      'order_expired',
      'order_not_found',
      'subscription_required',
      'subscription_inactive',
      'unknown_future_code',
    ]

    for (const code of codes) {
      const key = errorKeyFromCode(code) as MessageKey
      expect(getMessage(messages, key)).not.toBe(key)
    }

    expect(getMessage(messages, GENERIC_ERROR_KEY as MessageKey)).not.toBe(GENERIC_ERROR_KEY)
    expect(getMessage(messages, TIMEOUT_ERROR_KEY as MessageKey)).not.toBe(TIMEOUT_ERROR_KEY)
  })

  it('maps order statuses to existing copy', () => {
    const messages = getMessages('km')

    for (const status of ['paid', 'failed', 'expired', 'refunded', 'pending']) {
      const key = orderStatusMessageKey(status) as MessageKey
      expect(getMessage(messages, key)).not.toBe(key)
    }
  })
})
