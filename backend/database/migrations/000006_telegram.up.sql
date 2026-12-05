-- Telegram: channels, channel membership, webhook update dedupe, multi-step
-- conversation state and scheduled channel posts.

CREATE TABLE telegram_channels (
    id                   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    telegram_chat_id     BIGINT      NOT NULL UNIQUE,
    kind                 TEXT        NOT NULL,
    title                TEXT        NOT NULL,
    required_entitlement TEXT        NULL,
    invite_link          TEXT        NULL,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT telegram_channels_kind_valid CHECK (kind IN ('broadcast', 'subscribers_only'))
);

CREATE TABLE telegram_channel_members (
    id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    channel_id BIGINT      NOT NULL REFERENCES telegram_channels (id) ON DELETE CASCADE,
    user_id    BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    status     TEXT        NOT NULL DEFAULT 'invited',
    joined_at  TIMESTAMPTZ NULL,
    removed_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT telegram_channel_members_status_valid CHECK (status IN ('invited', 'member', 'removed')),
    CONSTRAINT telegram_channel_members_unique UNIQUE (channel_id, user_id)
);

CREATE INDEX telegram_channel_members_user_id_idx ON telegram_channel_members (user_id);
CREATE INDEX telegram_channel_members_status_idx ON telegram_channel_members (channel_id, status);

CREATE TABLE telegram_updates (
    id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    update_id    BIGINT      NOT NULL UNIQUE,
    received_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    processed_at TIMESTAMPTZ NULL,
    status       TEXT        NOT NULL DEFAULT 'received',
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT telegram_updates_status_valid CHECK (status IN ('received', 'processed', 'failed', 'ignored'))
);

CREATE INDEX telegram_updates_status_idx ON telegram_updates (status, received_at);

CREATE TABLE telegram_conversation_states (
    id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    telegram_account_id BIGINT      NOT NULL REFERENCES telegram_accounts (id) ON DELETE CASCADE,
    state_key           TEXT        NOT NULL,
    data                JSONB       NOT NULL DEFAULT '{}'::jsonb,
    expires_at          TIMESTAMPTZ NOT NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT telegram_conversation_states_unique UNIQUE (telegram_account_id, state_key)
);

CREATE INDEX telegram_conversation_states_expires_at_idx ON telegram_conversation_states (expires_at);

CREATE TABLE channel_posts (
    id                   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    channel_id           BIGINT      NOT NULL REFERENCES telegram_channels (id) ON DELETE CASCADE,
    kind                 TEXT        NOT NULL,
    body_km              TEXT        NOT NULL,
    scheduled_at         TIMESTAMPTZ NOT NULL,
    sent_at              TIMESTAMPTZ NULL,
    telegram_message_id  BIGINT      NULL,
    status               TEXT        NOT NULL DEFAULT 'scheduled',
    created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT channel_posts_status_valid CHECK (status IN ('scheduled', 'sent', 'failed', 'canceled'))
);

CREATE INDEX channel_posts_channel_id_idx ON channel_posts (channel_id);
CREATE INDEX channel_posts_due_idx ON channel_posts (status, scheduled_at);
