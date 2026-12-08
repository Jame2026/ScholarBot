import { z } from 'zod';

import { baseListQuerySchema } from '@admin/shared/lib/filters';
import { AUDIT_ACTION_OPTIONS, AUDIT_SUBJECT_TYPE_OPTIONS } from '../types';

/**
 * Zod schema for the audit-log list query.
 *
 * The two filter values are allow-listed from the catalogs this feature renders,
 * so a hand-edited `?action=` can never produce an error page — anything unknown
 * is dropped and the unfiltered trail is shown. Sorting is not offered: the audit
 * trail is append-only and always newest-first, which is the backend's order.
 */

const actionValues = AUDIT_ACTION_OPTIONS.map((option) => option.value);
const subjectTypeValues = AUDIT_SUBJECT_TYPE_OPTIONS.map((option) => option.value);

export const auditLogListQuerySchema = baseListQuerySchema.extend({
  action: z.enum(actionValues as unknown as [string, ...string[]]).optional().catch(undefined),
  subject_type: z
    .enum(subjectTypeValues as unknown as [string, ...string[]])
    .optional()
    .catch(undefined),
  subject_id: z
    .string()
    .trim()
    .max(120)
    .transform((value) => (value.length === 0 ? undefined : value))
    .optional()
    .catch(undefined),
});

export type AuditLogListQuery = z.infer<typeof auditLogListQuerySchema>;
