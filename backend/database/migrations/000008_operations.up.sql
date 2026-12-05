-- Operations: the outbound notification outbox, the append-only audit log and
-- feature flags for risky features.

CREATE TABLE notifications_outbox (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id         BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    channel         TEXT        NOT NULL DEFAULT 'telegram',
    template_key    TEXT        NOT NULL,
    payload         JSONB       NOT NULL DEFAULT '{}'::jsonb,
    status          TEXT        NOT NULL DEFAULT 'pending',
    attempts        INTEGER     NOT NULL DEFAULT 0,
    next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT notifications_outbox_channel_valid CHECK (channel IN ('telegram')),
    CONSTRAINT notifications_outbox_status_valid CHECK (status IN ('pending', 'sending', 'sent', 'failed', 'blocked')),
    CONSTRAINT notifications_outbox_attempts_non_negative CHECK (attempts >= 0)
);

CREATE INDEX notifications_outbox_due_idx ON notifications_outbox (status, next_attempt_at);
CREATE INDEX notifications_outbox_user_id_idx ON notifications_outbox (user_id);

CREATE TABLE audit_logs (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    actor_user_id BIGINT      NULL REFERENCES users (id) ON DELETE SET NULL,
    action        TEXT        NOT NULL,
    subject_type  TEXT        NOT NULL,
    subject_id    TEXT        NOT NULL,
    metadata      JSONB       NOT NULL DEFAULT '{}'::jsonb,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX audit_logs_actor_idx ON audit_logs (actor_user_id, created_at DESC);
CREATE INDEX audit_logs_subject_idx ON audit_logs (subject_type, subject_id, created_at DESC);
CREATE INDEX audit_logs_action_idx ON audit_logs (action, created_at DESC);

CREATE TABLE feature_flags (
    id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    key        TEXT        NOT NULL UNIQUE,
    is_enabled BOOLEAN     NOT NULL DEFAULT FALSE,
    rules      JSONB       NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
