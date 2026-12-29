-- What a merge from the Value rules page replaced (change merge-values-on-rules-page), so that it can be undone:
-- { name, values, renamer, absorbed: [rows], raw: [strings], previous }. NULL when there is nothing to undo.
ALTER TABLE value_rules ADD COLUMN IF NOT EXISTS previous jsonb;
