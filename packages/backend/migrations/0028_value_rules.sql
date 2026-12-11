-- Value rules (change value-merge-rules): a person's decision that some exact raw spellings of a text column are one value (`kind` 'merge'),
-- or that a group is kept apart (`kind` 'kept', no name). Stored with the source, gone with it. `dashboard_id` and `version` name the dashboard
-- version that made the rule (no foreign key: a rule outlives its dashboard); a kept record has no version.
CREATE TABLE value_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id uuid NOT NULL REFERENCES sources (id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('merge', 'kept')),
  CHECK (kind <> 'merge' OR name IS NOT NULL),
  table_name text NOT NULL,
  column_name text NOT NULL,
  name text,
  "values" jsonb NOT NULL,
  actor_id text,
  actor_kind text,
  actor_label text,
  dashboard_id uuid,
  version integer,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX value_rules_source_idx ON value_rules (source_id, table_name, column_name);

-- The chat outcomes `propose_merge` and `merged`, and the dashboard version reason `merge`.
-- Rebuilding a check scans the table under a short lock; both tables are small.
ALTER TABLE dashboard_messages DROP CONSTRAINT dashboard_messages_outcome_check;
ALTER TABLE dashboard_messages ADD CONSTRAINT dashboard_messages_outcome_check CHECK (outcome IN ('changes', 'clarify', 'message', 'propose_remove', 'propose_merge', 'merged'));
ALTER TABLE dashboard_versions DROP CONSTRAINT dashboard_versions_reason_check;
ALTER TABLE dashboard_versions ADD CONSTRAINT dashboard_versions_reason_check CHECK (reason IN ('create', 'generate', 'save', 'edit', 'revert', 'merge'));
