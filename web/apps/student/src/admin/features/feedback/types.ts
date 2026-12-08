import type { FeedbackRow } from '@scholarbot/api-client';

export type { FeedbackRow };

export const FEEDBACK_RATING_OPTIONS = [
  { value: 'up', labelKey: 'ui.status.up' },
  { value: 'down', labelKey: 'ui.status.down' },
] as const;
