'use client';

import { ConfirmReasonDialog } from '@/components/ConfirmReasonDialog';
import { useTranslate } from '@/components/LocaleProvider';
import { publishLessonAction } from '@/features/content-review/actions/publishLessonAction';
import { LESSON_REASON_MIN_LENGTH } from '@/features/content-review/schemas/lessonSchemas';

export interface PublishLessonDialogProps {
  lessonId: string;
}

/** Confirms publishing a lesson; the reason is mandatory and audited. */
export function PublishLessonDialog({ lessonId }: PublishLessonDialogProps) {
  const t = useTranslate();
  return (
    <ConfirmReasonDialog
      triggerLabel={t('content.actions.publish')}
      triggerVariant="primary"
      title={t('content.publish.title')}
      description={t('content.publish.description')}
      reasonLabel={t('common.reason')}
      minLength={LESSON_REASON_MIN_LENGTH}
      confirmLabel={t('content.actions.publish')}
      cancelLabel={t('common.cancel')}
      successMessage={t('content.publish.success')}
      onConfirm={({ reason }, csrfToken) => publishLessonAction({ lessonId, reason, csrfToken })}
    />
  );
}
