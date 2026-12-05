import type { FeedbackRow } from '@scholarbot/api-client';

/**
 * Feature-local types and helpers for student feedback on AI answers.
 *
 * The API stores `rating` as `1 | -1` (it is a score, not a string), but the URL
 * and the filter UI use the readable `up` / `down` slugs. That mapping lives here
 * so no component re-implements it and no raw numeric leaks into a URL.
 */

export type { FeedbackRow };

export const FEEDBACK_RATING_OPTIONS = [
  { value: 'up', labelKey: 'llm.feedback.ratings.up' },
  { value: 'down', labelKey: 'llm.feedback.ratings.down' },
] as const;

export type FeedbackRatingSlug = (typeof FEEDBACK_RATING_OPTIONS)[number]['value'];

/**
 * URL filter value (`up`/`down`) → the API's numeric `rating` value.
 * `null` means "no filter" and must not be sent at all.
 */
export function ratingFilterToNumber(value: FeedbackRatingSlug | undefined): 1 | -1 | null {
  if (value === 'up') {
    return 1;
  }
  if (value === 'down') {
    return -1;
  }
  return null;
}

/** Inverse of {@link ratingFilterToNumber}, for rendering a badge from a row. */
export function ratingToSlug(rating: number | string | null | undefined): FeedbackRatingSlug {
  return rating === 1 || rating === '1' || rating === 'up' ? 'up' : 'down';
}
