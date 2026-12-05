'use server';

import { revalidatePath, updateTag } from 'next/cache';

import type { ChannelPost } from '@scholarbot/api-client';

import { ADMIN_CACHE_TAGS, requireServerApiClient } from '@/server/api';
import { assertMutationAllowed } from '@/server/csrf';
import { actionFailure, actionSuccess, ZodPayloadError, type ActionResult } from '@/shared/lib/errors';
import { getAdminLocale } from '@/i18n/request';
import { assertCan } from '@/shared/lib/permissions';
import { requireRole } from '@/server/session';
import {
  dispatchChannelPostSchema,
  type DispatchChannelPostInput,
} from '../schemas/channel-post-schemas';

/**
 * Dispatches a channel post to Telegram now.
 *
 * Sends a Khmer message to every subscriber, so it is admin-only, needs a reason,
 * and is audited. The actual Telegram call happens in the backend worker — this
 * action only asks for the dispatch, which keeps the request path fast and
 * idempotent (CONVENTIONS.md §8).
 */
export async function dispatchChannelPostAction(
  input: DispatchChannelPostInput,
): Promise<ActionResult<ChannelPost>> {
  const locale = await getAdminLocale();

  try {
    await assertMutationAllowed({ csrfToken: input?.csrfToken });
    const session = await requireRole('admin');
    assertCan(session.role, 'dispatch_channel_posts');

    const parsed = dispatchChannelPostSchema.safeParse(input);
    if (!parsed.success) {
      throw new ZodPayloadError(parsed.error.issues.map((issue) => issue.message));
    }

    const { client } = await requireServerApiClient([ADMIN_CACHE_TAGS.channelPosts]);
    const post = await client.admin.channelPosts.dispatch(parsed.data.postId, {
      reason: parsed.data.reason,
    });

    updateTag(ADMIN_CACHE_TAGS.channelPosts);
    updateTag(ADMIN_CACHE_TAGS.overview);
    revalidatePath('/channels-posts');

    return actionSuccess(post);
  } catch (error) {
    return actionFailure(error, locale);
  }
}
