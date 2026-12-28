-- Who gave a value rule its name (change merged-spelling-fixes): the caller of the last rename, or the maker of a rule made under a name that is not
-- one of its spellings. Null for a rule that was renamed before this migration.
ALTER TABLE value_rules
  ADD COLUMN IF NOT EXISTS renamed_by_id text,
  ADD COLUMN IF NOT EXISTS renamed_by_kind text,
  ADD COLUMN IF NOT EXISTS renamed_by_label text;
