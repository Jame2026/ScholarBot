'use client';

import { ConfirmReasonDialog } from '@/shared/components/confirm-reason-dialog';
import { useTranslate } from '@/i18n/locale-provider';
import { dispatchChannelPostAction } from '../actions/dispatch-channel-post-action';
import { CHANNEL_POST_REASON_MIN_LENGTH } from '../schemas/channel-post-schemas';

export interface DispatchChannelPostDialogProps {
  postId: string;
}

/** Confirms sending a post to the Telegram channel; the reason is mandatory. */
export function DispatchChannelPostDialog({ postId }: DispatchChannelPostDialogProps) {
  const t = useTranslate();
  return (
    <ConfirmReasonDialog
      triggerLabel={t('channelPosts.dispatch.action')}
      triggerVariant="primary"
      title={t('channelPosts.dispatch.title')}
      description={t('channelPosts.dispatch.description')}
      reasonLabel={t('common.reason')}
      minLength={CHANNEL_POST_REASON_MIN_LENGTH}
      confirmLabel={t('channelPosts.dispatch.confirmLabel')}
      cancelLabel={t('common.cancel')}
      successMessage={t('channelPosts.dispatch.success')}
      onConfirm={({ reason }, csrfToken) => dispatchChannelPostAction({ postId, reason, csrfToken })}
    />
  );
}
