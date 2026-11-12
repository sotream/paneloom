-- Whether the distinct values of category columns (short text columns, such as a status) go to the model even when sample values are off.
-- On by default, for new and existing installations; an admin changes it in Settings.
ALTER TABLE settings ADD COLUMN category_values boolean NOT NULL DEFAULT true;
