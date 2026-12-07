-- The dashboard version a person's message was sent on, so the widget it was for can still be named after the widget is gone.
-- Nullable, no backfill: a message stored before reads the newest version created at or before its time.
ALTER TABLE dashboard_messages ADD COLUMN base_version integer;
