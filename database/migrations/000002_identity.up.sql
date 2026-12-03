-- Identity: students, their Telegram accounts, roles and API/admin sessions.
-- A user is identified externally by public_id (ULID); the bigint id never
-- leaves the backend.

CREATE TABLE users (
    id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    public_id    TEXT        NOT NULL UNIQUE,
    display_name TEXT        NOT NULL DEFAULT '',
    role         TEXT        NOT NULL DEFAULT 'student',
    grade_id     BIGINT      NULL REFERENCES grades (id) ON DELETE SET NULL,
    locale       TEXT        NOT NULL DEFAULT 'km',
    status       TEXT        NOT NULL DEFAULT 'active',
    last_seen_at TIMESTAMPTZ NULL,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT users_role_valid CHECK (role IN ('student', 'admin', 'support')),
    CONSTRAINT users_locale_valid CHECK (locale IN ('km', 'en')),
    CONSTRAINT users_status_valid CHECK (status IN ('active', 'blocked'))
);

CREATE INDEX users_grade_id_idx ON users (grade_id);
CREATE INDEX users_role_idx ON users (role);

CREATE TABLE telegram_accounts (
    id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id          BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    telegram_user_id BIGINT      NOT NULL UNIQUE,
    username         TEXT        NULL,
    chat_id          BIGINT      NOT NULL,
    language_code    TEXT        NOT NULL DEFAULT '',
    is_blocked       BOOLEAN     NOT NULL DEFAULT FALSE,
    linked_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX telegram_accounts_user_id_idx ON telegram_accounts (user_id);
CREATE INDEX telegram_accounts_chat_id_idx ON telegram_accounts (chat_id);

CREATE TABLE auth_tokens (
    id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id    BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    token_hash TEXT        NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX auth_tokens_user_id_idx ON auth_tokens (user_id);
CREATE INDEX auth_tokens_expires_at_idx ON auth_tokens (expires_at);
