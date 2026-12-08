import { redirect } from 'next/navigation';

import { ADMIN_ROUTES } from '@admin/shared/constants/routes';

/**
 * `/llm-usage` has no view of its own: the sidebar links its two child pages.
 * Redirect the bare segment to the request log so a typed or bookmarked URL
 * lands somewhere useful instead of a 404.
 */
export default function LlmUsageIndexPage(): never {
  redirect(ADMIN_ROUTES.llmUsageRequests);
}
