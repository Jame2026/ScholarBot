-- A student's reading progress, one row per (user, lesson). A lesson is done
-- once completed_at is set; last_opened_at drives "continue reading".
CREATE TABLE lesson_progress (
    id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id        BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    lesson_id      BIGINT NOT NULL REFERENCES lessons (id) ON DELETE CASCADE,
    last_opened_at TIMESTAMPTZ NOT NULL,
    completed_at   TIMESTAMPTZ,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT lesson_progress_user_lesson_unique UNIQUE (user_id, lesson_id)
);

-- The unique index covers user_id lookups; lesson_id needs its own for the FK.
CREATE INDEX lesson_progress_lesson_id_idx ON lesson_progress (lesson_id);
