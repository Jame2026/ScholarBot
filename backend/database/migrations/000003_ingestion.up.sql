-- Ingestion bookkeeping. One run per ingestion pass; one item per document so
-- that skipped and unreadable documents are auditable with a reason.

CREATE TABLE ingestion_runs (
    id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    started_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    finished_at    TIMESTAMPTZ NULL,
    status         TEXT        NOT NULL DEFAULT 'running',
    documents_seen INTEGER     NOT NULL DEFAULT 0,
    created        INTEGER     NOT NULL DEFAULT 0,
    updated        INTEGER     NOT NULL DEFAULT 0,
    skipped        INTEGER     NOT NULL DEFAULT 0,
    error_summary  TEXT        NULL,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT ingestion_runs_status_valid CHECK (status IN ('running', 'completed', 'partial', 'failed'))
);

CREATE INDEX ingestion_runs_started_at_idx ON ingestion_runs (started_at DESC);

CREATE TABLE ingestion_run_items (
    id                 BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    ingestion_run_id   BIGINT      NOT NULL REFERENCES ingestion_runs (id) ON DELETE CASCADE,
    source_document_id BIGINT      NULL REFERENCES source_documents (id) ON DELETE SET NULL,
    status             TEXT        NOT NULL,
    message            TEXT        NULL,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT ingestion_run_items_status_valid CHECK (status IN ('created', 'updated', 'skipped', 'failed'))
);

CREATE INDEX ingestion_run_items_run_id_idx ON ingestion_run_items (ingestion_run_id);
CREATE INDEX ingestion_run_items_source_document_id_idx ON ingestion_run_items (source_document_id);
