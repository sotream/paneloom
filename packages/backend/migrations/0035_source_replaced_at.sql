-- When the file of a CSV source was last replaced (change designer-answers-1280). A file replaced before the upgrade takes the time
-- from its `replace` row in `audit`; NULL when there is none.
ALTER TABLE sources ADD COLUMN IF NOT EXISTS replaced_at timestamptz;
UPDATE sources s SET replaced_at = (SELECT max(a.at) FROM audit a WHERE a.source_id = s.id AND a.kind = 'replace' AND a.status = 'ok')
  WHERE s.type = 'csv';
