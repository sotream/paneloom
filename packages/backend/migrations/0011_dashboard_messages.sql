-- The conversation of a dashboard (the assistant panel): one thread per dashboard, kept with it and gone with it.
-- `seq` orders the thread; `version` is the dashboard version a turn stored (only for an answer that changed widgets);
-- `detail` holds what the panel draws from an answer: the changed widgets, the options of a question, the widgets of a removal proposal.
CREATE TABLE dashboard_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seq bigint GENERATED ALWAYS AS IDENTITY,
  dashboard_id uuid NOT NULL REFERENCES dashboards (id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  text text NOT NULL,
  outcome text CHECK (outcome IN ('changes', 'clarify', 'message', 'propose_remove')),
  widget_id text,
  version integer,
  detail jsonb,
  actor_id text,
  actor_kind text,
  actor_label text,
  at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX dashboard_messages_thread_idx ON dashboard_messages (dashboard_id, seq);

-- The audit log also records a chat turn (kind 'chat').
-- Briefly locks `audit` while the check is rebuilt; the table is small.
ALTER TABLE audit DROP CONSTRAINT audit_kind_check;
ALTER TABLE audit ADD CONSTRAINT audit_kind_check CHECK (kind IN ('generate', 'edit', 'run', 'delete', 'chat'));
