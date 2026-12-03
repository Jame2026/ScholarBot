import type { ChannelPost } from '@scholarbot/api-client';

/** Feature-local types for Telegram channel posts. */
export type { ChannelPost };

export const CHANNEL_POST_STATUS_OPTIONS = [
  { value: 'draft', labelKey: 'channelPosts.status.draft' },
  { value: 'scheduled', labelKey: 'channelPosts.status.scheduled' },
  { value: 'dispatched', labelKey: 'channelPosts.status.dispatched' },
  { value: 'failed', labelKey: 'channelPosts.status.failed' },
] as const;

/**
 * A post can be dispatched while it has not been sent yet. `failed` is included so
 * an operator can retry a failed send; `dispatched` is terminal.
 */
export function isDispatchable(post: Pick<ChannelPost, 'status'>): boolean {
  return post.status !== 'dispatched';
}

/** Trimmed preview of the Khmer body for table cells (CSS clamps the rest). */
export function bodyPreview(body: string, maxChars = 120): string {
  const normalized = body.replace(/\s+/g, ' ').trim();
  if (normalized.length <= maxChars) {
    return normalized;
  }
  // Slice on grapheme boundaries so a Khmer cluster is never cut mid-character.
  const segmenter = new Intl.Segmenter('km', { granularity: 'grapheme' });
  let result = '';
  for (const { segment } of segmenter.segment(normalized)) {
    if (result.length + segment.length > maxChars - 1) {
      break;
    }
    result += segment;
  }
  return `${result}…`;
}
