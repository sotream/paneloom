-- Who made a version, as the authentication layer named them: the actor id (a hash for a person), its kind and its display label.
-- Absent for every version written before this migration.
ALTER TABLE dashboard_versions ADD COLUMN actor_id text, ADD COLUMN actor_kind text, ADD COLUMN actor_label text;
