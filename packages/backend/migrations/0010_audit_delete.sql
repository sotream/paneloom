-- The audit log also records the deletion of a source and of its dashboards (kind 'delete').
-- Briefly locks `audit` while the check is rebuilt; the table is small.
ALTER TABLE audit DROP CONSTRAINT audit_kind_check;
ALTER TABLE audit ADD CONSTRAINT audit_kind_check CHECK (kind IN ('generate', 'edit', 'run', 'delete'));
