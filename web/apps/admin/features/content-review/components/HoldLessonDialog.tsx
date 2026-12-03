'use client';

import { ConfirmReasonDialog } from '@/components/ConfirmReasonDialog';
import { useTranslate } from '@/components/LocaleProvider';
import { holdLessonAction } from '@/features/content-review/actions/holdLessonAction';
import { LESSON_REASON_MIN_LENGTH } from '@/features/content-review/schemas/lessonSchemas';

export interface HoldLessonDialogProps {
  lessonId: string;
}

/** Confirms pulling a published lesson back out of student view. */
export function HoldLessonDialog({ lessonId }: HoldLessonDialogProps) {
  const t = useTranslate();
  return (
    <ConfirmReasonDialog
      triggerLabel={t('content.actions.hold')}
      triggerVariant="danger"
      title={t('content.hold.title')}
      description={t('content.hold.description')}
      reasonLabel={t('content.hold.noteLabel')}
      minLength={LESSON_REASON_MIN_LENGTH}
      confirmLabel={t('content.actions.hold')}
      cancelLabel={t('common.cancel')}
      successMessage={t('content.hold.success')}
      onConfirm={({ reason }, csrfToken) => holdLessonAction({ lessonId, reason, csrfToken })}
    />
  );
}
