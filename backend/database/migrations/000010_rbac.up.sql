-- RBAC (ROLES_PERMISSIONS.md §8): a user holds several roles through user_roles.
-- System role bundles are defined in code (internal/kernel/authz); only role
-- membership lives here. users.role is replaced by user_roles.

CREATE TABLE roles (
    id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code       TEXT        NOT NULL UNIQUE,
    name_en    TEXT        NOT NULL,
    name_km    TEXT        NOT NULL,
    is_system  BOOLEAN     NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT roles_code_format CHECK (code ~ '^[a-z_]+$')
);

CREATE TABLE user_roles (
    id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id    BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    role_id    BIGINT      NOT NULL REFERENCES roles (id) ON DELETE RESTRICT,
    granted_by BIGINT      NULL REFERENCES users (id) ON DELETE SET NULL,
    granted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT user_roles_user_role_unique UNIQUE (user_id, role_id)
);

CREATE INDEX user_roles_role_id_idx ON user_roles (role_id);
CREATE INDEX user_roles_granted_by_idx ON user_roles (granted_by);

INSERT INTO roles (code, name_en, name_km, is_system) VALUES
    ('student',        'Student',        'សិស្ស',                 TRUE),
    ('support',        'Support',        'ផ្នែកជំនួយ',             TRUE),
    ('content_editor', 'Content editor', 'អ្នកកែសម្រួលមាតិកា',    TRUE),
    ('admin',          'Admin',          'អ្នកគ្រប់គ្រង',          TRUE),
    ('owner',          'Owner',          'ម្ចាស់',                 TRUE);

-- Everyone keeps the student base role; staff also keep their old role.
INSERT INTO user_roles (user_id, role_id)
SELECT u.id, r.id FROM users u JOIN roles r ON r.code = 'student';

INSERT INTO user_roles (user_id, role_id)
SELECT u.id, r.id FROM users u JOIN roles r ON r.code = u.role
WHERE u.role IN ('admin', 'support');

DROP INDEX users_role_idx;
ALTER TABLE users DROP CONSTRAINT users_role_valid;
ALTER TABLE users DROP COLUMN role;
