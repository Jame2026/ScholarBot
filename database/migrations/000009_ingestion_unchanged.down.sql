-- Rolling back re-introduces the narrower item status set, so any 'unchanged'
-- rows are first rewritten to 'skipped' (the closest prior meaning). The counter
-- is dropped last because it depends on nothing else.

UPDATE ingestion_run_items SET status = 'skipped' WHERE status = 'unchanged';

ALTER TABLE ingestion_run_items
    DROP CONSTRAINT ingestion_run_items_status_valid;

ALTER TABLE ingestion_run_items
    ADD CONSTRAINT ingestion_run_items_status_valid
    CHECK (status IN ('created', 'updated', 'skipped', 'failed'));

ALTER TABLE ingestion_runs
    DROP CONSTRAINT IF EXISTS ingestion_runs_unchanged_non_negative;

ALTER TABLE ingestion_runs
    DROP COLUMN IF EXISTS unchanged;
