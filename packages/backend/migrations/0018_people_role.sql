-- The role of a person at their last sign-in (or bearer JWT record): viewer, editor or admin, NULL for none. Additive: a replica of the previous version ignores the column.
ALTER TABLE people ADD COLUMN role text CHECK (role IN ('viewer', 'editor', 'admin'));
