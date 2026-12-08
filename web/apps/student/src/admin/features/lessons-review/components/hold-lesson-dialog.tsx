'use client';

import { useTranslate } from '@admin/i18n/locale-provider';
import { ConfirmReasonDialog } from '@admin/shared/components/confirm-reason-dialog';
import { reviewLessonAction } from '../actions/review-lesson-action';
import { LESSON_REASON_MIN_LENGTH } from '../schemas/lesson-schemas';

export interface HoldLessonDialogProps {
  lessonId: string;
}

/** Confirms moving a published lesson back to draft, out of student view. */
export function HoldLessonDialog({ lessonId }: HoldLessonDialogProps) {
  const t = useTranslate();
  return (
    <ConfirmReasonDialog
      triggerLabel={t('ui.lessons.unpublish')}
      triggerVariant="danger"
      title={t('content.hold.title')}
      description={t('content.hold.description')}
      reasonLabel={t('content.hold.noteLabel')}
      minLength={LESSON_REASON_MIN_LENGTH}
      confirmLabel={t('ui.lessons.unpublish')}
      cancelLabel={t('common.cancel')}
      successMessage={t('content.hold.success')}
      onConfirm={({ reason }, csrfToken) =>
        reviewLessonAction({ lessonId, publish: false, reason, csrfToken })
      }
    />
  );
}
