-- A revert records the version it restored and that version's creation time (copied, so it stays when the version is deleted). Additive and nullable: a replica of the previous version ignores the columns.
ALTER TABLE dashboard_versions ADD COLUMN restored_from integer, ADD COLUMN restored_from_at timestamptz;
