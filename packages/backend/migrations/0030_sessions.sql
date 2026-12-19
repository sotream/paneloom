-- Server-side sessions (security-before-public): a session cookie counts only while its row exists.
CREATE TABLE sessions (sid text PRIMARY KEY, person_id text NOT NULL, expires_at timestamptz NOT NULL);
CREATE INDEX sessions_expires_idx ON sessions (expires_at);
CREATE INDEX sessions_person_idx ON sessions (person_id);

-- The groups of the last sign-in, read by the job re-authorization with the role.
ALTER TABLE people ADD COLUMN groups text[] NOT NULL DEFAULT '{}';

-- Backfill from the newest job stamp of each person creator, so the upgrade does not pause the jobs of a person who has not signed in since.
UPDATE people p
   SET role = COALESCE(p.role, j.role),
       groups = CASE WHEN p.groups = '{}' THEN j.groups ELSE p.groups END
  FROM (SELECT DISTINCT ON (created_by_id) created_by_id, created_by_role AS role, created_by_groups AS groups
          FROM jobs WHERE created_by_kind = 'user' ORDER BY created_by_id, created_at DESC) j
 WHERE p.id = j.created_by_id;
