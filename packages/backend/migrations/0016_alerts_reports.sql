-- Alerts, scheduled reports and their notifications (change alerts-and-reports).
-- Additive: no existing table changes except the audit kind check, so a replica of the previous version keeps running during a rolling update.
-- No column holds a plaintext webhook address or secret: `url_ciphertext` and `secret_ciphertext` are sealed values.

CREATE TABLE webhook_destinations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  url_ciphertext text NOT NULL,
  host text NOT NULL,
  port integer NOT NULL,
  secret_ciphertext text NOT NULL,
  previous_secret_ciphertext text,
  previous_secret_until timestamptz,
  secret_rotated_at timestamptz,
  created_by_id text,
  created_by_kind text,
  created_by_label text,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('alert', 'report')),
  name text NOT NULL,
  dashboard_id uuid NOT NULL REFERENCES dashboards (id) ON DELETE CASCADE,
  widget_id text,
  config jsonb NOT NULL DEFAULT '{}',
  schedule jsonb NOT NULL,
  timezone text NOT NULL DEFAULT 'UTC',
  enabled boolean NOT NULL DEFAULT true,
  disabled_reason text CHECK (disabled_reason IS NULL OR disabled_reason ~ '^[a-z_]{1,40}$'),
  state text NOT NULL DEFAULT 'ok' CHECK (state IN ('ok', 'triggered', 'error')),
  state_since timestamptz NOT NULL DEFAULT clock_timestamp(),
  streak integer NOT NULL DEFAULT 0,
  failures integer NOT NULL DEFAULT 0,
  notified_trigger boolean NOT NULL DEFAULT false,
  -- when the last `alert.triggered` notice was queued (the cooldown) and the last notice of any kind (the reminder)
  last_trigger_at timestamptz,
  last_notice_at timestamptz,
  last_value double precision,
  last_checked_at timestamptz,
  last_error_class text,
  anchor_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  next_run_at timestamptz,
  lease_owner text,
  lease_until timestamptz,
  recipients text[] NOT NULL DEFAULT '{}',
  created_by_id text,
  created_by_kind text,
  created_by_label text,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX jobs_due_idx ON jobs (next_run_at) WHERE enabled;
CREATE INDEX jobs_dashboard_idx ON jobs (dashboard_id);

CREATE TABLE job_webhooks (
  job_id uuid NOT NULL REFERENCES jobs (id) ON DELETE CASCADE,
  destination_id uuid NOT NULL REFERENCES webhook_destinations (id) ON DELETE RESTRICT,
  PRIMARY KEY (job_id, destination_id)
);
CREATE INDEX job_webhooks_destination_idx ON job_webhooks (destination_id);

-- `outcome` holds numbers, states and classes only; a manual run is keyed by its start time.
CREATE TABLE job_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid NOT NULL REFERENCES jobs (id) ON DELETE CASCADE,
  scheduled_for timestamptz NOT NULL,
  trigger text NOT NULL CHECK (trigger IN ('scheduled', 'manual')),
  status text NOT NULL CHECK (status IN ('ok', 'no_data', 'partial', 'error', 'skipped')),
  attempts integer NOT NULL DEFAULT 1,
  error_class text,
  dashboard_version integer,
  outcome jsonb,
  trace_id text,
  started_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  finished_at timestamptz,
  UNIQUE (job_id, scheduled_for, trigger)
);

-- `id` is the dedupe key sent with the message; `target` is a destination id or a hash of the address, never the address.
CREATE TABLE deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id uuid NOT NULL REFERENCES job_runs (id) ON DELETE CASCADE,
  job_id uuid NOT NULL,
  channel text NOT NULL CHECK (channel IN ('email', 'webhook')),
  target text NOT NULL,
  event text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed', 'blocked', 'dropped')),
  attempts integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  lease_owner text,
  lease_until timestamptz,
  error_class text,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  sent_at timestamptz,
  UNIQUE (run_id, target)
);
CREATE INDEX deliveries_due_idx ON deliveries (next_attempt_at) WHERE status = 'pending';

-- The audit log also records jobs and notifications (kinds 'alert', 'report', 'notify', 'job').
-- Briefly locks `audit` while the check is rebuilt; the table is small.
ALTER TABLE audit DROP CONSTRAINT audit_kind_check;
ALTER TABLE audit ADD CONSTRAINT audit_kind_check CHECK (kind IN ('generate', 'edit', 'run', 'delete', 'chat', 'replace', 'export', 'alert', 'report', 'notify', 'job'));
