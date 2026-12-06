/**
 * Admin: ingestion runs (read-only; runs are started by the ingestion worker).
 */

import type { ApiTransport } from '../../core/fetcher'
import type { Id, IsoDateTime, Paginated } from '../../core/wire'
import { adminQuery, type AdminListParams } from './params'

export type IngestionRunStatus = 'running' | 'completed' | 'partial' | 'failed'

export interface IngestionRun {
  id: Id
  status: IngestionRunStatus
  documents_seen: number
  created: number
  updated: number
  unchanged: number
  skipped: number
  error_summary: string | null
  started_at: IsoDateTime
  finished_at: IsoDateTime | null
  duration_ms: number | null
}

export interface IngestionRunItem {
  id: Id
  source_document_id: Id | null
  status: 'created' | 'updated' | 'unchanged' | 'skipped' | 'failed'
  message: string | null
  created_at: IsoDateTime
}

export interface IngestionRunDetail {
  run: IngestionRun
  items: IngestionRunItem[]
}

export interface AdminIngestionEndpoints {
  list: (params?: AdminListParams) => Promise<Paginated<IngestionRun>>
  get: (id: Id) => Promise<IngestionRunDetail>
}

export function createAdminIngestionEndpoints(http: ApiTransport): AdminIngestionEndpoints {
  return {
    list: (params) => http.getList<IngestionRun>('/ingestion-runs', { query: adminQuery(params) }),
    get: (id) => http.get<IngestionRunDetail>(`/ingestion-runs/${encodeURIComponent(id)}`),
  }
}
