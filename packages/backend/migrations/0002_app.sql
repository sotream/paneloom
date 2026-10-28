CREATE TABLE sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key text NOT NULL UNIQUE,
  name text NOT NULL,
  type text NOT NULL CHECK (type IN ('postgres', 'csv')),
  -- postgres: v1.<iv>.<data>, the encrypted connection URL; csv: NULL
  config_ciphertext text,
  pg_schema text,
  dataset_id text,
  dataset jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE dashboards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id uuid NOT NULL REFERENCES sources (id) ON DELETE RESTRICT,
  title text NOT NULL,
  current_version integer NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE dashboard_versions (
  dashboard_id uuid NOT NULL REFERENCES dashboards (id) ON DELETE CASCADE,
  version integer NOT NULL,
  reason text NOT NULL CHECK (reason IN ('create', 'generate', 'save', 'edit', 'revert')),
  document jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (dashboard_id, version)
);

CREATE TABLE settings (
  id integer PRIMARY KEY CHECK (id = 1),
  include_samples boolean NOT NULL DEFAULT false,
  redact_columns jsonb NOT NULL DEFAULT '[]'
);
INSERT INTO settings (id) VALUES (1);

-- No foreign keys: entries outlive their dashboard and source.
CREATE TABLE audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  at timestamptz NOT NULL DEFAULT clock_timestamp(),
  kind text NOT NULL CHECK (kind IN ('generate', 'edit', 'run')),
  status text NOT NULL,
  duration_ms integer NOT NULL,
  source_id uuid,
  dashboard_id uuid,
  widget_id text,
  text text,
  sql text,
  params jsonb,
  model text,
  prompt_ids jsonb
);
CREATE INDEX audit_at_idx ON audit (at DESC, id DESC);
