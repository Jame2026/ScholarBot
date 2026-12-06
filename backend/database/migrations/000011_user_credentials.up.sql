-- Email and/or phone + password login for any user. What a user may do after
-- login comes from their roles, not from this table. Passwords are bcrypt hashes.
-- user_id is the primary key, which is also the index on this foreign key.
CREATE TABLE user_credentials (
    user_id       BIGINT PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    email         TEXT UNIQUE CONSTRAINT user_credentials_email_valid CHECK (email = lower(email) AND email LIKE '%_@_%'),
    phone         TEXT UNIQUE CONSTRAINT user_credentials_phone_valid CHECK (phone ~ '^0[1-9][0-9]{7,8}$'),
    password_hash TEXT NOT NULL,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT user_credentials_has_login CHECK (email IS NOT NULL OR phone IS NOT NULL)
);
