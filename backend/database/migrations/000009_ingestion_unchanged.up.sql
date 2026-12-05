-- Ingestion idempotency: record documents and lessons whose content hash did not
-- change. A re-run of an unmodified source must be a no-op, and "unchanged" is
-- not a failure: it is the expected result of re-ingesting the same document.
-- The counter and item status are added rather than overloading `skipped`, which
-- means "we could not read or map this document" and drives the failure report.

ALTER TABLE ingestion_runs
    ADD COLUMN unchanged INTEGER NOT NULL DEFAULT 0;

ALTER TABLE ingestion_runs
    ADD CONSTRAINT ingestion_runs_unchanged_non_negative CHECK (unchanged >= 0);

ALTER TABLE ingestion_run_items
    DROP CONSTRAINT ingestion_run_items_status_valid;

ALTER TABLE ingestion_run_items
    ADD CONSTRAINT ingestion_run_items_status_valid
    CHECK (status IN ('created', 'updated', 'unchanged', 'skipped', 'failed'));
