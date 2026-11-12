-- What a person changed in a manual version, as the inspector's history shows it:
-- { "widgetId", "action": "edit" | "pin" | "unpin" | "undo", "field"?, "value"? }.
-- Absent for generations, AI edits, reverts and every earlier version.
ALTER TABLE dashboard_versions ADD COLUMN change jsonb;
