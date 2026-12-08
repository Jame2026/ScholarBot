'use client';

import { useTranslate } from '@admin/i18n/locale-provider';
import { ConfirmReasonDialog } from '@admin/shared/components/confirm-reason-dialog';
import { reviewLessonAction } from '../actions/review-lesson-action';
import { LESSON_REASON_MIN_LENGTH } from '../schemas/lesson-schemas';

export interface PublishLessonDialogProps {
  lessonId: string;
}

/** Confirms publishing a draft; the reason is mandatory and audited. */
export function PublishLessonDialog({ lessonId }: PublishLessonDialogProps) {
  const t = useTranslate();
  return (
    <ConfirmReasonDialog
      triggerLabel={t('ui.lessons.publish')}
      triggerVariant="primary"
      title={t('content.publish.title')}
      description={t('content.publish.description')}
      reasonLabel={t('common.reason')}
      minLength={LESSON_REASON_MIN_LENGTH}
      confirmLabel={t('ui.lessons.publish')}
      cancelLabel={t('common.cancel')}
      successMessage={t('content.publish.success')}
      onConfirm={({ reason }, csrfToken) =>
        reviewLessonAction({ lessonId, publish: true, reason, csrfToken })
      }
    />
  );
}
