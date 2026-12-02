-- The class of a refusal, written with a `rejected` entry; null for every other entry and for entries written before this migration.
ALTER TABLE audit ADD COLUMN reason text CHECK (reason IN ('budget_exceeded', 'query_rejected'));
