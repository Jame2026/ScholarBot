import { describe, expect, it } from 'vitest'

import type { ProgressSummary, Subject } from '@scholarbot/api-client'

import { defaultSubjectId, lessonPath, progressTone, telegramShareUrl } from './progress-helpers'

describe('telegramShareUrl', () => {
  it('builds a t.me share link with an encoded url and Khmer text', () => {
    expect(telegramShareUrl('https://app.example.com/km/lessons/2/7/42', 'សមីការ ដឺក្រេទី២')).toBe(
      'https://t.me/share/url?url=https%3A%2F%2Fapp.example.com%2Fkm%2Flessons%2F2%2F7%2F42&text=%E1%9E%9F%E1%9E%98%E1%9E%B8%E1%9E%80%E1%9E%B6%E1%9E%9A%20%E1%9E%8A%E1%9E%BA%E1%9E%80%E1%9F%92%E1%9E%9A%E1%9F%81%E1%9E%91%E1%9E%B8%E1%9F%A2',
    )
  })
})

describe('progressTone', () => {
  it.each([
    [0, 'none'],
    [33, 'low'],
    [49, 'low'],
    [50, 'good'],
    [100, 'done'],
  ] as const)('%i%% is %s', (percent, tone) => {
    expect(progressTone(percent)).toBe(tone)
  })
})

describe('lessonPath', () => {
  it('builds the reader route from subject, chapter and lesson ids', () => {
    expect(lessonPath('km', { subject_id: '2', chapter_id: '7', lesson_id: '42' })).toBe(
      '/km/lessons/2/7/42',
    )
  })
})

describe('defaultSubjectId', () => {
  const subject = (id: string): Subject => ({ id, code: id, name_km: id, name_en: id })
  const math = subject('2')
  const physics = subject('3')
  const reading = (subjectId: string | null): ProgressSummary => ({
    completed: 0,
    total: 1,
    percent: 0,
    subjects: [],
    completed_lesson_ids: [],
    continue: subjectId
      ? { lesson_id: '42', chapter_id: '7', subject_id: subjectId, title_km: 'x', number: 1, opened_at: '' }
      : null,
  })

  it('keeps a requested subject that exists', () => {
    expect(defaultSubjectId([math, physics], '3', reading('2'))).toBe('3')
  })

  it('falls back to the subject being read, then the first subject', () => {
    expect(defaultSubjectId([physics, math], 'nope', reading('2'))).toBe('2')
    expect(defaultSubjectId([physics, math], undefined, reading(null))).toBe('3')
  })

  it('is null when there are no subjects', () => {
    expect(defaultSubjectId([], '2', null)).toBeNull()
  })
})
