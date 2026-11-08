-- What was typed to make a version: a generation's request, or an AI edit's instruction and the widget it targeted.
-- A manual save, a revert and every earlier version have neither.
ALTER TABLE dashboard_versions ADD COLUMN request text, ADD COLUMN widget_id text;
