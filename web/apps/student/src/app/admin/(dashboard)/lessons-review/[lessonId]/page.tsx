import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';

import {
  canHold,
  canPublish,
  getLesson,
  HoldLessonDialog,
  LessonSectionsPreview,
  PublishLessonDialog,
} from '@admin/features/lessons-review';
import { getTranslator } from '@admin/i18n/request';
import { requireStaff } from '@admin/server/session';
import { DetailGrid } from '@admin/shared/components/detail-grid';
import { Panel } from '@admin/shared/components/panel';
import { StatusBadge } from '@admin/shared/components/status-badge';
import { ADMIN_ROUTES } from '@admin/shared/constants/routes';
import { can } from '@admin/shared/lib/permissions';
import { PageHeader } from '@admin/widgets/page-header';

export const metadata: Metadata = { title: 'Lesson review' };

/** Full-page lesson review: metadata, every section, publish / move-to-draft. */
export default async function LessonDetailPage({ params }: { params: Promise<{ lessonId: string }> }) {
  const { lessonId } = await params;
  const session = await requireStaff();
  const t = await getTranslator();
  const lesson = await getLesson(decodeURIComponent(lessonId));
  if (!lesson) {
    notFound();
  }
  const canManage = can(session.role, 'manage_content');

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={lesson.title_km}
        description={lesson.summary_km ?? undefined}
        breadcrumb={
          <Link href={ADMIN_ROUTES.lessonsReview} className="hover:underline">
            {t('nav.content')}
          </Link>
        }
        actions={
          canManage ? (
            <>
              {canHold(lesson) ? <HoldLessonDialog lessonId={lesson.id} /> : null}
              {canPublish(lesson) ? <PublishLessonDialog lessonId={lesson.id} /> : null}
            </>
          ) : (
            <span className="text-xs text-foreground-muted">{t('content.detail.readOnlyNote')}</span>
          )
        }
      />

      <Panel title={t('content.detail.review')}>
        <DetailGrid
          fields={[
            { label: t('common.status'), value: <StatusBadge area="ui" status={lesson.status} /> },
            { label: t('content.detail.chapter'), value: <code className="font-mono text-xs">#{lesson.chapter_id}</code> },
            { label: t('ui.dashboard.lesson'), value: String(lesson.number) },
            { label: t('content.detail.sectionCount'), value: String(lesson.sections.length) },
          ]}
        />
      </Panel>

      <Panel title={t('content.detail.sections')}>
        <LessonSectionsPreview sections={lesson.sections} t={t} />
      </Panel>
    </div>
  );
}
