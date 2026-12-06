-- Restores users.role. Several roles collapse into one: owner and admin become
-- admin, support stays support, everything else becomes student.

ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'student';

UPDATE users u SET role = 'support'
WHERE EXISTS (SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id
              WHERE ur.user_id = u.id AND r.code = 'support');

UPDATE users u SET role = 'admin'
WHERE EXISTS (SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id
              WHERE ur.user_id = u.id AND r.code IN ('admin', 'owner'));

ALTER TABLE users ADD CONSTRAINT users_role_valid CHECK (role IN ('student', 'admin', 'support'));
CREATE INDEX users_role_idx ON users (role);

DROP TABLE IF EXISTS user_roles;
DROP TABLE IF EXISTS roles;
