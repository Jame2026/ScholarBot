-- AI: grounded tutor conversations, per-request cost/latency accounting,
-- retrieval audit rows, feedback and quota counters.
--
-- pgvector must be available (CREATE EXTENSION requires a superuser or a managed
-- provider flag). The embedding dimension is fixed per column: changing models
-- means a new column/table and a re-embed, never an in-place update.

CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE lesson_chunks (
    id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    lesson_id         BIGINT      NOT NULL REFERENCES lessons (id) ON DELETE CASCADE,
    lesson_section_id BIGINT      NULL REFERENCES lesson_sections (id) ON DELETE SET NULL,
    grade_id          BIGINT      NOT NULL REFERENCES grades (id) ON DELETE RESTRICT,
    subject_id        BIGINT      NOT NULL REFERENCES subjects (id) ON DELETE RESTRICT,
    chunk_index       INTEGER     NOT NULL,
    text_km           TEXT        NOT NULL,
    token_count       INTEGER     NOT NULL DEFAULT 0,
    embedding         VECTOR(1536) NULL,
    embedding_model   TEXT        NOT NULL DEFAULT '',
    content_hash      TEXT        NOT NULL,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT lesson_chunks_unique_position UNIQUE (lesson_id, chunk_index),
    CONSTRAINT lesson_chunks_token_count_non_negative CHECK (token_count >= 0)
);

CREATE INDEX lesson_chunks_lesson_id_idx ON lesson_chunks (lesson_id);
CREATE INDEX lesson_chunks_section_id_idx ON lesson_chunks (lesson_section_id);
CREATE INDEX lesson_chunks_scope_idx ON lesson_chunks (grade_id, subject_id);
CREATE INDEX lesson_chunks_content_hash_idx ON lesson_chunks (content_hash);
CREATE INDEX lesson_chunks_embedding_hnsw_idx
    ON lesson_chunks USING hnsw (embedding vector_cosine_ops);

CREATE TABLE conversations (
    id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    public_id  TEXT        NOT NULL UNIQUE,
    user_id    BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    channel    TEXT        NOT NULL,
    grade_id   BIGINT      NULL REFERENCES grades (id) ON DELETE SET NULL,
    subject_id BIGINT      NULL REFERENCES subjects (id) ON DELETE SET NULL,
    status     TEXT        NOT NULL DEFAULT 'open',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT conversations_channel_valid CHECK (channel IN ('telegram', 'web')),
    CONSTRAINT conversations_status_valid CHECK (status IN ('open', 'closed'))
);

CREATE INDEX conversations_user_id_idx ON conversations (user_id, created_at DESC);

CREATE TABLE messages (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    conversation_id BIGINT      NOT NULL REFERENCES conversations (id) ON DELETE CASCADE,
    role            TEXT        NOT NULL,
    content         TEXT        NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT messages_role_valid CHECK (role IN ('user', 'assistant', 'system'))
);

CREATE INDEX messages_conversation_id_idx ON messages (conversation_id, created_at);

CREATE TABLE llm_requests (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    conversation_id BIGINT      NULL REFERENCES conversations (id) ON DELETE SET NULL,
    message_id      BIGINT      NULL REFERENCES messages (id) ON DELETE SET NULL,
    provider        TEXT        NOT NULL,
    model           TEXT        NOT NULL,
    prompt_version  TEXT        NOT NULL,
    input_tokens    INTEGER     NOT NULL DEFAULT 0,
    output_tokens   INTEGER     NOT NULL DEFAULT 0,
    cost_micro_usd  BIGINT      NOT NULL DEFAULT 0,
    latency_ms      INTEGER     NOT NULL DEFAULT 0,
    status          TEXT        NOT NULL,
    error           TEXT        NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT llm_requests_status_valid CHECK (status IN ('succeeded', 'failed', 'timeout', 'refused'))
);

CREATE INDEX llm_requests_conversation_id_idx ON llm_requests (conversation_id);
CREATE INDEX llm_requests_message_id_idx ON llm_requests (message_id);
CREATE INDEX llm_requests_created_at_idx ON llm_requests (created_at DESC);
CREATE INDEX llm_requests_status_idx ON llm_requests (status);

CREATE TABLE retrieval_logs (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    llm_request_id  BIGINT      NOT NULL REFERENCES llm_requests (id) ON DELETE CASCADE,
    lesson_chunk_id BIGINT      NOT NULL REFERENCES lesson_chunks (id) ON DELETE CASCADE,
    score           REAL        NOT NULL,
    rank            INTEGER     NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX retrieval_logs_llm_request_id_idx ON retrieval_logs (llm_request_id, rank);
CREATE INDEX retrieval_logs_lesson_chunk_id_idx ON retrieval_logs (lesson_chunk_id);

CREATE TABLE message_feedback (
    id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    message_id BIGINT      NOT NULL REFERENCES messages (id) ON DELETE CASCADE,
    rating     TEXT        NOT NULL,
    comment    TEXT        NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT message_feedback_rating_valid CHECK (rating IN ('up', 'down')),
    CONSTRAINT message_feedback_unique_message UNIQUE (message_id)
);

CREATE INDEX message_feedback_rating_idx ON message_feedback (rating, created_at DESC);

CREATE TABLE usage_counters (
    id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id      BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    key          TEXT        NOT NULL,
    period_start TIMESTAMPTZ NOT NULL,
    period_end   TIMESTAMPTZ NOT NULL,
    used         BIGINT      NOT NULL DEFAULT 0,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT usage_counters_unique_period UNIQUE (user_id, key, period_start),
    CONSTRAINT usage_counters_used_non_negative CHECK (used >= 0)
);

CREATE INDEX usage_counters_user_key_idx ON usage_counters (user_id, key, period_start DESC);
