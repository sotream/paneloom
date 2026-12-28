-- Row rules (change add-leave-out-rows): a person's decision about unusual rows of a column, stored per source and gone with it: `leave_out` makes every query of the table
-- skip them, `keep` stops the question. `value` is the number of `nines` and 0 for `after_today`. `dashboard_id` and `version` name the dashboard version that made the rule.
CREATE TABLE IF NOT EXISTS row_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id uuid NOT NULL REFERENCES sources (id) ON DELETE CASCADE,
  table_name text NOT NULL,
  column_name text NOT NULL,
  test text NOT NULL CHECK (test IN ('after_today', 'nines')),
  value integer NOT NULL DEFAULT 0,
  kind text NOT NULL CHECK (kind IN ('leave_out', 'keep')),
  actor_id text,
  actor_kind text,
  actor_label text,
  dashboard_id uuid,
  version integer,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (source_id, table_name, column_name, test, value)
);

-- The chat outcomes `propose_rows` and `rows_decided`. Rebuilding a check scans the table under a short lock; the table is small.
ALTER TABLE dashboard_messages DROP CONSTRAINT dashboard_messages_outcome_check;
ALTER TABLE dashboard_messages ADD CONSTRAINT dashboard_messages_outcome_check CHECK (outcome IN ('changes', 'clarify', 'message', 'propose_remove', 'propose_merge', 'merged', 'propose_rows', 'rows_decided'));
