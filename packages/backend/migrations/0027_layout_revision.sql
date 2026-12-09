-- Layout saves into the current version (widget-rows): a counter the layout route and every save check, so a layout saved by another editor
-- is never lost. Every new version sets it back to 0. Not null with a default: existing dashboards start at 0, no backfill.
ALTER TABLE dashboards ADD COLUMN layout_revision integer NOT NULL DEFAULT 0;
