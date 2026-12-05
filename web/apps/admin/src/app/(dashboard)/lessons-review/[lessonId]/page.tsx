import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';

import { Card } from '@scholarbot/ui';

import { DateTimeText } from '@/shared/components/date-time-text';
import { DetailGrid } from '@/shared/components/detail-grid';
import { PageHeader } from '@/widgets/page-header/components/page-header';
import { StatusBadge } from '@/shared/components/status-badge';
import { HoldLessonDialog } from '@/features/lessons-review/components/hold-lesson-dialog';
import { LessonSectionsPreview } from '@/features/lessons-review/components/lesson-sections-preview';
import { PublishLessonDialog } from '@/features/lessons-review/components/publish-lesson-dialog';
import { canHold, canPublish } from '@/features/lessons-review/types';
import { getLesson } from '@/features/lessons-review/queries/lessons-queries';
import { getTranslator } from '@/i18n/request';
import { can } from '@/shared/lib/permissions';
import { requireStaff } from '@/server/session';

export const metadata: Metadata = { title: 'Lesson review' };

/**
 * Lesson review page.
 *
 * Shows the Khmer section preview (the thing a reviewer actually has to read) and
 * the publish/hold actions. Publishing requires a reason; both actions are
 * admin-only and re-checked server-side.
 */
export default async function LessonReviewPage({
  params,
}: {
  params: Promise<{ lessonId: string }>;
}) {
  const { lessonId } = await params;
  const session = await requireStaff();
  const t = await getTranslator();
  const lesson = await getLesson(decodeURIComponent(lessonId));

  if (!lesson) {
    notFound();
  }

  const canPublishLesson = can(session.role, 'manage_content');

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={lesson.title_km || t('content.detail.noTitle')}
        description={lesson.title_en || undefined}
        breadcrumb={
          <Link href="/lessons-review" className="hover:underline">
            {t('content.title')}
          </Link>
        }
        actions={
          canPublishLesson ? (
            <div className="flex items-center gap-2">
              {canPublish(lesson) ? <PublishLessonDialog lessonId={lesson.public_id} /> : null}
              {canHold(lesson) ? <HoldLessonDialog lessonId={lesson.public_id} /> : null}
            </div>
          ) : (
            <span className="text-xs text-slate-500">{t('content.detail.readOnlyNote')}</span>
          )
        }
      />

      <Card title={t('content.detail.review')}>
        <DetailGrid
          fields={[
            {
              label: t('content.columns.status'),
              value: <StatusBadge area="content" status={lesson.status} />,
            },
            { label: t('content.detail.chapter'), value: <code className="text-xs">{lesson.chapter_id}</code> },
            { label: t('content.detail.grade'), value: <code className="text-xs">{lesson.grade_id}</code> },
            {
              label: t('content.detail.subject'),
              value: <code className="text-xs">{lesson.subject_id}</code>,
            },
            {
              label: t('content.detail.estimatedMinutes'),
              value: String(lesson.estimated_minutes),
            },
            { label: t('content.detail.sortOrder'), value: String(lesson.sort_order) },
            {
              label: t('content.detail.publishedAt'),
              value: <DateTimeText value={lesson.published_at} fallback={t('common.none')} />,
            },
            {
              label: t('content.detail.sectionCount'),
              value: String(lesson.sections.length),
            },
          ]}
        />
      </Card>

      <LessonSectionsPreview sections={lesson.sections} />
    </div>
  );
}
