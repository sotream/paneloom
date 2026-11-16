## Decisions

- **A version bump, not a loosening.** Making `columns` objects and a bar chart single-measure breaks every stored dashboard that has the old shape. The catalog already has the machinery for this (`migrateDashboard`, `dashboardMigrations`). The project has no release yet, so the migration is cheap now and expensive later.
- **Migrated when read.** Stored versions stay as written (version 1). A read of a stored version runs the migration and validates the result; a save writes version 2. `revert` therefore works on old versions and a new version written by it is version 2.
- **Bar chart migration.** A bar chart with a bucketed dimension is a time chart, so it becomes a `LineChart` with the same query and the props `title` and `yFormat`. A bar chart with several measures keeps the first measure; `orderBy` entries and nothing else that named a dropped alias are removed. `variant` and `showLegend` are dropped.
- **Table migration.** The old `columns` list of aliases (or, when absent, every measure then dimension of the query) becomes column objects: the type is `number` for a measure, `date` for a dimension with a bucket and `text` for another dimension; the label is the alias with underscores as spaces and the first letter upper-cased, cut to 24 characters; the priority is 1 for the first three columns, 2 for the next two and 3 for the rest; columns beyond the eighth are dropped. `sort` is taken from the first `orderBy` entry whose alias is a kept column. `pageSize` is dropped. A migration never invents a delta, a threshold or a polarity.
- **`previous` for a delta.** A delta column compares `field` with another numeric column of the same result named by `previous`; that column may also be shown or may be one of the query's measures that no column displays. A column of another type has no `previous` or `polarity`.
- **Labels carry the unit.** `label` is the header text with the unit after a comma ("MRR, $"), 1 to 24 characters of safe text; the designer's rule is that a raw field name is never a header.
- **Limits that follow the design.** A bar chart query has `limit` at most 50 (more categories belong in a table); a table has at most 8 columns; `top` of a bar chart is 3 to 20.
- **No guessing of `summable`.** The model sets it for a measure that can be summed (a count or a total) and leaves it off for an average, a ratio or a percentage. When unsure it is off, which means a cut at `top` and the note's "Show all", never a wrong sum.
- **The prompt.** `usage` is read by the model, so changing it changes the prompt. The change is gated on the measured eval in `docs/model.md`. The scripted provider and the cases that produce or check a bar chart or table are updated in the same change.

## Open questions

- For the owner: run the before and after eval with the key; merge only when no case drops.
- For the designer: a bar chart over a time dimension becomes a line chart in the migration; is that what she wants for old dashboards, or should they be dropped as invalid?
