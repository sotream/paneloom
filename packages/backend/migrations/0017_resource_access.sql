-- Per-resource access (change per-resource-access). Additive; nothing becomes hidden: every existing dashboard and source is 'open'.
-- Old code keeps working on the new columns (defaults), so a replica of the previous version runs during a rolling update.

ALTER TABLE dashboards
  ADD COLUMN access text NOT NULL DEFAULT 'open' CHECK (access IN ('open', 'restricted')),
  ADD COLUMN owner_id text,
  ADD COLUMN owner_kind text CHECK (owner_kind IN ('user', 'token', 'static')),
  ADD CONSTRAINT dashboards_owner_pair CHECK ((owner_id IS NULL) = (owner_kind IS NULL));
ALTER TABLE sources
  ADD COLUMN access text NOT NULL DEFAULT 'open' CHECK (access IN ('open', 'restricted'));

-- The owner of an existing dashboard is the actor of its first version, by kind AND id (id spaces are not disjoint).
-- When there is no actor or its kind is not one of the three, both stay NULL: no owner.
UPDATE dashboards d SET owner_id = v.actor_id, owner_kind = v.actor_kind
  FROM dashboard_versions v
  WHERE v.dashboard_id = d.id AND v.version = 1 AND v.actor_id IS NOT NULL AND v.actor_kind IN ('user', 'token', 'static');

-- A principal is a user (actor id), a group (the exact claim value) or an API token (its id).
CREATE TABLE dashboard_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dashboard_id uuid NOT NULL REFERENCES dashboards (id) ON DELETE CASCADE,
  principal_kind text NOT NULL CHECK (principal_kind IN ('user', 'group', 'token')),
  principal_id text NOT NULL,
  principal_label text,
  level text NOT NULL CHECK (level IN ('view', 'edit', 'manage')),
  created_by_id text,
  created_by_label text,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (dashboard_id, principal_kind, principal_id)
);
CREATE INDEX dashboard_grants_principal_idx ON dashboard_grants (principal_kind, principal_id);

CREATE TABLE source_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id uuid NOT NULL REFERENCES sources (id) ON DELETE CASCADE,
  principal_kind text NOT NULL CHECK (principal_kind IN ('user', 'group', 'token')),
  principal_id text NOT NULL,
  principal_label text,
  level text NOT NULL CHECK (level IN ('use')),
  created_by_id text,
  created_by_label text,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (source_id, principal_kind, principal_id)
);
CREATE INDEX source_grants_principal_idx ON source_grants (principal_kind, principal_id);

-- The directory for the grant picker: an id and a display label, never an email.
CREATE TABLE people (
  id text PRIMARY KEY,
  label text NOT NULL,
  last_seen_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

-- What the claim check of a job needs about its creator (the role of a person, the groups at creation).
ALTER TABLE jobs
  ADD COLUMN created_by_groups text[] NOT NULL DEFAULT '{}',
  ADD COLUMN created_by_role text;

ALTER TABLE audit DROP CONSTRAINT audit_kind_check;
ALTER TABLE audit ADD CONSTRAINT audit_kind_check CHECK (kind IN ('generate', 'edit', 'run', 'delete', 'chat', 'replace', 'export', 'alert', 'report', 'notify', 'job', 'access'));
