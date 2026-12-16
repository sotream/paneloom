## Context

Source: the designer's issue #1080, "Rename a source" (https://github.com/sotream/paneloom/issues/1080). Figma: PTD-Components, SourceCard `state=renaming` (csv, postgres); Dashboards & Sources, "Sources · ⋯ menu" and "Sources · Rename in place · Light / Dark · 1440". The 17 Nov design note (connect-postgres-structured) said rename "changes name only" when it is added, and the key never changes.

## Decisions

Copied from the issue.

**Decision**

- An admin can rename a source. Only `name` changes (1–80 characters, no control characters, the same rule as on create). The key, the dataset and every dashboard stay as they are.
- Same pattern as renaming a dashboard card (`CardRename`): "Rename" is the first item in the source card's "⋯" menu. The name on the card becomes an input with the text selected; Enter or leaving the field saves, Escape cancels, focus returns to the name. An empty or unchanged name saves nothing.
- Menu order: Rename, Currency…, Replace file (CSV only), Access…, divider, Delete source.
- The input: `size-control-s` high, `space-2` padding, `border-control`, `radius-control`, `surface-default`, `title` text style, `focus-ring-surface`. The "⋯" stays visible while the input has focus, as on hover.
- Names don't have to be unique (the key tells sources apart, as with dashboards).
- API: `PATCH /sources/{id}` accepts `name` as well as `currency`.
- Activity: one `settings` row, "Renamed source <old> to <new>". Older rows keep the name they were written with. No dashboard version is written.
- The new name shows wherever the name is shown today (card, dashboard meta line, Source filter on Dashboards, source select in Ask AI, Copy for AI).

**Why**

- Replace file keeps the old name: replace `sales_Q3.csv` with `sales_Q4.csv` and the source is still "sales_Q3".
- The name comes from the file name, so cards end up as "Report snapshot 8633…" with no way to fix it.
- The key is immutable and is what dashboards store, so a rename can't break anything.

**Rejected**

- No rename: the name goes stale after Replace file.
- A Name field in Replace file: that dialog is about the data; two decisions in one form.
- A separate rename dialog: one field doesn't need one; in-place matches dashboards.
- A pencil next to the name on the source page, as on a dashboard: renaming a source is rare (the name is asked for when the source is added), so the card menu is enough. Dashboards have the pencil because AI names them and people rename them often.
- Unique names: not needed, the key is unique.
- A new dashboard version on rename: the dashboards don't change.

## Choices where the issue is silent

- The server stores the name as sent, as the create routes do; the card trims what the person typed before it compares and sends.
- A body with neither `name` nor `currency` is `400`; `name` and `currency` may come together. A `name` equal to the stored one is `200` with no audit entry.
- The input's accessible name is "Source name" and a failed save shows the error Notice "The name could not be saved. It is unchanged." (the wording of the currency failure).
- The audit entry carries the source's id as `sourceId`, as "Added source" does; a rename also writes the structured log line the currency change writes.
- Read-only toward user data sources holds: a rename writes only the app's own store.
