-- Counts for budgets: one row per kind, key and minute. Keys are a source id or an actor id, never text.
CREATE TABLE usage (
  kind text NOT NULL,
  key text NOT NULL,
  bucket_start timestamptz NOT NULL,
  amount bigint NOT NULL,
  PRIMARY KEY (kind, key, bucket_start)
);
CREATE INDEX usage_bucket_idx ON usage (bucket_start);

ALTER TABLE audit ADD COLUMN trace_id text;
