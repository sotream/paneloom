-- The audit kind `settings` (change privacy-activity): privacy switches, hidden columns and new sources.
-- Rebuilding the check takes an ACCESS EXCLUSIVE lock on `audit` for the time it scans the table: brief, but writes to the log wait for it.
ALTER TABLE audit DROP CONSTRAINT audit_kind_check;
ALTER TABLE audit ADD CONSTRAINT audit_kind_check CHECK (kind IN ('generate', 'edit', 'run', 'delete', 'chat', 'replace', 'export', 'alert', 'report', 'notify', 'job', 'access', 'settings'));
