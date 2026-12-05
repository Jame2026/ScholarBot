/**
 * Admin: document ingestion runs.
 *
 * An ingestion run processes textbook documents into lesson drafts; partial runs
 * surface per-item errors so an operator can retry just the failed documents.
 */

import type { ApiTransport } from '../../core/fetcher'
import type { Id, IsoDateTime, Paginated } from '../../core/wire'
import { adminQuery, type AdminListParams } from './params'

/** Ingestion run lifecycle. */
export type IngestionRunStatus = 'pending' | 'running' | 'succeeded' | 'failed' | 'partial'

/** Document ingestion run. */
export interface IngestionRun {
  public_id: Id
  source: string
  status: IngestionRunStatus
  items_total: number
  items_succeeded: number
  items_failed: number
  started_at: IsoDateTime
  finished_at: IsoDateTime | null
}

/** One document processed inside an ingestion run. */
export interface IngestionRunItem {
  public_id: Id
  run_id: Id
  external_ref: string
  content_hash: string
  status: 'pending' | 'succeeded' | 'failed' | 'skipped'
  error: string | null
}

/** `GET /admin/v1/ingestion-runs/{id}` — a run with its items. */
export interface IngestionRunDetail extends IngestionRun {
  items: IngestionRunItem[]
}

/** Admin ingestion namespace. */
export interface AdminIngestionEndpoints {
  list: (params?: AdminListParams) => Promise<Paginated<IngestionRun>>
  get: (id: Id) => Promise<IngestionRunDetail>
}

/** Build the admin ingestion endpoints on top of the shared transport. */
export function createAdminIngestionEndpoints(http: ApiTransport): AdminIngestionEndpoints {
  return {
    list: (params) =>
      http.getList<IngestionRun>('/admin/ingestion-runs', { query: adminQuery(params) }),
    get: (id) => http.get<IngestionRunDetail>(`/admin/ingestion-runs/${encodeURIComponent(id)}`),
  }
}
