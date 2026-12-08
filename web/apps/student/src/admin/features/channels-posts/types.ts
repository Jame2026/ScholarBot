import type { ChannelPost } from '@scholarbot/api-client';

import { CHANNEL_POST_STATUSES } from '@admin/shared/lib/filters';

export type { ChannelPost };

export const CHANNEL_POST_STATUS_OPTIONS = CHANNEL_POST_STATUSES.map((value) => ({
  value,
  labelKey: `ui.status.${value}`,
}));
