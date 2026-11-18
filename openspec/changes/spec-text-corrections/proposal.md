## Why

Five statements of changes that are merged or not yet archived do not match the code or the decisions taken since. A merged or unarchived change is not edited by another change's author, so they are corrected here, as MODIFIED deltas by requirement name with the whole text. Each was checked against the code at `origin/main`.

## What Changes

1. **No "Key" field in the CSV upload** (`replace-csv-source`, not yet archived). Its deltas `source-screens` and `sources-api` rewrite "Upload a CSV" from an old text: a "Key" field, a required `key` (`key=<key>`), a `409` for Key. The living specs have no Key: the key is derived from the name (`deriveSourceKey`), `key` is optional on the API. Both requirements are given whole with the current text plus what `replace-csv-source` really adds (TSV: the hint, `accept`, the content type, the `415` sentence). Archiving `replace-csv-source` and then this change leaves no Key. Code: none; the dialog has no Key field and `uploadCsv` sends `name` only.
2. **The type control is named "Type"** (`mysql-adapter`, "The Connect dialog offers a database type"). The accessible name of a `SegmentedControl` is its visible label, so it is "Type", not "Database type". Spec only: the control is not built (it waits for `mysql-adapter` 3.5).
3. **No engine badge** (`mysql-adapter`, "The sources list names the type"). The engine is the first segment of the meta line ("MySQL", "MariaDB", "PostgreSQL", "CSV"). Code: already right (`Sources.tsx` passes `meta={[sourceMeta(s), status(s)]}` to `SourceCard`, which has no badge); spec only. The "6 tables" segment is not built and not promised.
4. **First run** (same requirement). The text now points at "The empty Sources page" as `review-fixes-3-corrections` changed it: "Connect database" and "Upload CSV file" side by side, no page action, and "No sources yet" for a person who is not an admin. Spec only; the code (#387) already does this.
5. **"Preparing…"** (`widget-inspector`, "The Query tab has an Export data section"). The text of the pressed button uses the ellipsis character U+2026, not three dots. Code: `EXPORT_PREPARING` in `messages.ts`, the frontend test and `docs/ui.md`.

## Capabilities

### Modified Capabilities

- `source-screens`: "Upload a CSV"; "The Connect dialog offers a database type" and "The sources list names the type" (both added by `mysql-adapter`, not yet archived).
- `sources-api`: "Upload a CSV".
- `widget-inspector`: "The Query tab has an Export data section".

Archive order: `replace-csv-source` and `mysql-adapter` first, then this change.
