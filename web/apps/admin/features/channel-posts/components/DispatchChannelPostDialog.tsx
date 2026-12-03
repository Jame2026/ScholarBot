'use client';

import { ConfirmReasonDialog } from '@/components/ConfirmReasonDialog';
import { useTranslate } from '@/components/LocaleProvider';
import { dispatchChannelPostAction } from '@/features/channel-posts/actions/dispatchChannelPostAction';
import { CHANNEL_POST_REASON_MIN_LENGTH } from '@/features/channel-posts/schemas/channelPostSchemas';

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
