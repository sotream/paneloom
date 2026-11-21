-- Whether row counts and data checks (counts and yes or no, never a value) go to the model.
-- On by default, for new and existing installations; an admin changes it in Settings.
ALTER TABLE settings ADD COLUMN quality_signals boolean NOT NULL DEFAULT true;
