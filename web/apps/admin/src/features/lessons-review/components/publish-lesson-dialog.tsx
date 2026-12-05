'use client';

import { ConfirmReasonDialog } from '@/shared/components/confirm-reason-dialog';
import { useTranslate } from '@/i18n/locale-provider';
import { publishLessonAction } from '../actions/publish-lesson-action';
import { LESSON_REASON_MIN_LENGTH } from '../schemas/lesson-schemas';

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
