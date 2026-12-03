import { KpiCard } from '@/components/KpiCard';
import type { AdminLocale } from '@/lib/messages';
import type { OverviewCounts } from '@/features/overview/queries/overviewQueries';

export interface KpiGridProps {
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
export function KpiGrid({ counts, locale, labels, hrefs }: KpiGridProps) {
  const cards = [
    { label: labels.totalUsers, value: counts.users, href: hrefs.users },
    { label: labels.activeSubscriptions, value: counts.activeSubscriptions, href: hrefs.subscriptions },
    { label: labels.pendingOrders, value: counts.pendingOrders, href: hrefs.pendingOrders },
    { label: labels.paidOrders, value: counts.paidOrders, href: hrefs.paidOrders },
    { label: labels.ingestionRuns, value: counts.ingestionRuns, href: hrefs.ingestion },
    { label: labels.channelPosts, value: counts.channelPosts, href: hrefs.channelPosts },
    { label: labels.llmRequests, value: counts.llmRequests, href: hrefs.llmRequests },
    { label: labels.feedbackTotal, value: counts.feedback, href: hrefs.feedback },
  ];

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {cards.map((card) => (
        <KpiCard
          key={card.label}
          label={card.label}
          value={card.value}
          locale={locale}
          hint={labels.kpiHint}
          href={card.href}
        />
      ))}
    </div>
  );
}
