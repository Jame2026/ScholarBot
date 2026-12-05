import { StatCard, type StatCardProps } from './stat-card';
import type { AdminLocale } from '@/i18n/messages';
import type { OverviewCounts } from '../queries/overview-counts';

export interface StatGridProps {
  counts: OverviewCounts;
  locale: AdminLocale;
  labels: {
    totalUsers: string;
    activeSubscriptions: string;
    pendingOrders: string;
    paidOrders: string;
    ingestionRuns: string;
    channelPosts: string;
    llmRequests: string;
    feedbackTotal: string;
    kpiHint: string;
  };
  hrefs: {
    users: string;
    subscriptions: string;
    pendingOrders: string;
    paidOrders: string;
    ingestion: string;
    channelPosts: string;
    llmRequests: string;
    feedback: string;
  };
}

/** The eight overview KPIs, each linking to its filtered list. */
export function StatGrid({ counts, locale, labels, hrefs }: StatGridProps) {
  const cards: StatCardProps[] = [
    { label: labels.totalUsers, value: counts.users, locale, href: hrefs.users, hint: labels.kpiHint },
    {
      label: labels.activeSubscriptions,
      value: counts.activeSubscriptions,
      locale,
      href: hrefs.subscriptions,
      hint: labels.kpiHint,
    },
    {
      label: labels.pendingOrders,
      value: counts.pendingOrders,
      locale,
      href: hrefs.pendingOrders,
      hint: labels.kpiHint,
    },
    {
      label: labels.paidOrders,
      value: counts.paidOrders,
      locale,
      href: hrefs.paidOrders,
      hint: labels.kpiHint,
    },
    {
      label: labels.ingestionRuns,
      value: counts.ingestionRuns,
      locale,
      href: hrefs.ingestion,
      hint: labels.kpiHint,
    },
    {
      label: labels.channelPosts,
      value: counts.channelPosts,
      locale,
      href: hrefs.channelPosts,
      hint: labels.kpiHint,
    },
    {
      label: labels.llmRequests,
      value: counts.llmRequests,
      locale,
      href: hrefs.llmRequests,
      hint: labels.kpiHint,
    },
    {
      label: labels.feedbackTotal,
      value: counts.feedback,
      locale,
      href: hrefs.feedback,
      hint: labels.kpiHint,
    },
  ];

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {cards.map((card) => (
        <StatCard
          key={card.label}
          label={card.label}
          value={card.value}
          locale={card.locale}
          hint={card.hint}
          href={card.href}
        />
      ))}
    </div>
  );
}
