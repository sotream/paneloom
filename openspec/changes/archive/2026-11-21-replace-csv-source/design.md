## Context

What the code does today (main at `7300c90`):

- **Upload.** `POST /api/v1/sources/csv?key&name&currency` is a separate Fastify plugin (`csvRoute`, `removeAllContentTypeParsers`, one parser for `text/csv`), so the raw body is a stream and any other content type is `415`. The file name arrives in `x-paneloom-filename` and is used for nothing but the **table name** (`tableNameOf` in `load.ts`). Nothing checks the extension or the MIME type of the file on the server. The loader reads the stream within 50 MiB, analyses it (`analyzeCsv`: encoding, delimiter among `, ; \t |`, header, types, limits), then in one sandbox transaction creates the schema `csv_<datasetId>` (comment `paneloom:csv-sandbox`), the table, the rows and the grants to the reader. The source row stores `dataset_id` and `dataset = { table, rowCount, columns: [{ name, type }] }` (logical types). Errors are mapped by `csvUploadError`.
- **Runs.** `withSource` builds the reader connection with the schema `csv_${source.dataset_id}` from the source row the request read. Nothing is cached. A widget's `query` has `source` (the key, which does not change) and `table` (the dataset's table name).
- **Delete.** `DELETE /sources/{id}?dashboards=N` locks the source row, counts dashboards, writes audit rows inside the transaction, commits, then `dropDataset` (idempotent; `dataset_not_found` ignored; other failures logged at `error`, answer unchanged).
- **Validation.** `validateWidget(widget, { schema, others })` of `@paneloom/catalog` already says `unknown_column` and `type_mismatch` for a widget against a schema; `checkDocument` applies it to every saved dashboard against the live schema. A run compiles against the live schema, and a missing column or table is a `DataError`, answered `422 query_rejected`; the widget shows `E_QUERY_REJECTED`, "This query can't be run on the source as it is. Try editing the widget."
- **Audit.** `audit.kind` has a check (`0010` added `delete`, `0011` added `chat`). Each migration that changes shape has an upgrade fixture of the store before it.
- **Dialogs.** The present `Dialog` has no Close button and puts the main action first. The designer's Dialog (five types) is a separate change; see "Dependency".

## Decisions

### 1. Two routes: a preview by analysis, then the `PUT`

The confirm dialog must list the dashboards and name the affected widgets **before** the person confirms, and it must always be shown, also when nothing breaks. A single `PUT` that answers `409` with the list when widgets are affected cannot do that when none are. So:

- `POST /sources/{id}/csv/preview` runs `previewCsv` (a thin export over the reader and `analyzeCsv` that `loadCsv` already uses: parse, infer types, no database). The cost is one parse of the file and no write: no temporary dataset to create and clean up, no sandbox traffic, nothing to leak if the person closes the tab.
- The file is sent twice (preview, then `PUT`); at most 50 MiB each, and the client holds the `File`. If the file changed on disk in between, the `PUT` compares again and the `affected` number guards the difference (decision 2).

Rejected: a temporary dataset for the preview (a write for a question, and cleanup); a hash or `previewId` kept on the server (state the service does not have); one `PUT` with `?dryRun=1` (a `PUT` that does not write, with a role and OpenAPI entry that lie).

### 2. The confirming parameter is a number, like `dashboards=N`

`PUT /sources/{id}/csv?affected=<N>`. N is the number of affected widgets the person was shown. The server compares the new file, counts again inside the transaction (decision 7) and requires: no affected widget, or `N` equal to the count. Otherwise `409 widgets_affected` with the fresh `preview`. A script that does not send `affected` can still replace a file that breaks nothing, and cannot break widgets by accident, the same safety `source_in_use` gives a delete.

A count is not a fingerprint: if one affected widget is fixed and another becomes affected between preview and `PUT`, the count is the same and the person did not see the second. The effect is only that the widget shows its normal error. A digest of the affected ids would close that; it costs a stable serialisation in two places for a case that costs nothing worse than an error on a widget. Kept simple; say if you want the digest.

The dashboards on the source are not confirmed: a dashboard created meanwhile reads the new file like the others and loses nothing.

### 3. The request body and the checks

Exactly the upload's: a raw body, `Content-Type: text/csv`, up to 50 MiB, limits and `csvUploadError` shared (one function, so the replace cannot drift from the upload), `x-paneloom-filename` accepted and **ignored**. There is no `key`, `name` or `currency` query: they belong to the source and do not change.

**The table name is kept** (the owner's rule "widgets keep working if the columns have the same names" fails if the table is renamed): `loadCsv` gets `tableName: source.dataset.table`. A name that `sanitizeIdentifier` made may not survive being sanitised again (a 63 character name ending in `_`), so the loader keeps a `tableName` that already is a valid lower-case identifier as it is (`csv-loader` delta).

Role: `admin`, like the upload and the delete; the guard runs before the body is read (`403` first). Both routes go in `PERMISSIONS`; the test that lists every route covers them.

Only CSV sources: `409 source_not_csv` (a state of the resource, not a bad request, and the same family as `source_in_use`), checked after `404` and before `503`, so a PostgreSQL source never learns about the sandbox.

### 4. The comparison and the affected widgets ("the same names")

By **name**, the sanitised identifier, because that is the only thing a widget refers to. "Order Date" and "order_date" are the same column. A rename is a removal plus an addition (the server cannot tell the two apart, and does not guess).

Types: `kept` (same type), `retyped` (same name, other type), `added`, `removed`. A column whose type changed is **reported** in the preview and in `changes`, but a widget is named as affected only if it would **break**. That is decided by the existing validator on the widget with the new schema: `unknown_column` (missing) and `type_mismatch` (`type_changed`, for example `sum` over a column that became text, or a filter value that no longer fits). A widget that only counts rows is not named when the column it counts changed from number to text, because it still works; naming it would be noise that teaches people to ignore the list. This reuses one rule instead of writing a second one: the helper is `validateWidget`, called per widget (a call on the whole dashboard is cut at 50 issues, which would hide widgets of a large dashboard).

How a widget's columns are found: the validator's issues carry the path of the query part (`/query/measures/k/field`, `/query/dimensions/k/field`, `/query/filters/k/field|op|value`). Filter widgets are widgets with a dimension on their column, so they come out the same way. The column is read from the query at that path. The listing per dashboard is by widget title (`title`, else `label`, else id, as `copy.ts` does).

Not counted: `filter_too_many_values` (the analysis has no distinct counts), layout and other codes (the stored document is already valid), and dashboard-level filter application, which skips a widget silently (`column_not_in_table`) and is not an error.

### 5. Atomicity

```
file -> loadCsv(new dataset, table = old table)          sandbox: one transaction (its own)
     -> compare with source.dataset
     -> BEGIN; SELECT source FOR UPDATE;
        same dataset_id as compared? dashboards -> affected == N?
        UPDATE sources SET dataset_id, dataset; INSERT audit (replace); COMMIT
     -> dropDataset(old)                                  after the commit, idempotent
```

The new dataset is complete before the source row moves, so at every instant the source points at a whole dataset. The only states a crash can leave are an orphan new dataset (before the commit) or an orphan old one (after), both found by the `paneloom:csv-sandbox` comment and logged with their ids at `error` (the delete's own rule). Dropping first would risk a source with no data. On every refusal or failure before the commit the new dataset is dropped (a failed drop is logged); the source row and the old dataset were never touched, so "on failure the old data stays" holds by construction, not by rollback of the sandbox.

Audit: the success row is written in the transaction (so the swap and its record are one fact), as `delete` does. An unexpected failure writes an `error` row outside it. A refusal writes nothing. The `kind` check is widened by `0012_audit_replace.sql`; the metrics counter folds an unknown `kind` into `other`, as it does for `delete`.

### 6. Concurrency

- **Two replacements at once.** Both load their own dataset. Each takes the row lock for its swap; the second finds `dataset_id` changed from the one it compared with and answers `409 source_changed`, dropping its dataset. The first wins. The person who got `source_changed` is told to choose the file again.
- **A delete at the same time.** The second transaction finds no row: `404`, new dataset dropped.
- **A dashboard created or changed meanwhile.** Creating a dashboard takes a share lock on the source row, so it waits for the swap or is counted by it. A save of a new version of an existing dashboard does not lock the source; the count may miss it. The cost is that a widget shows its error state, nothing is lost.
- **A widget run in flight.** Runs read the source row once and open fresh connections to `csv_<that id>`. A query already running on the old tables holds `ACCESS SHARE` locks; `DROP SCHEMA ... CASCADE` needs `ACCESS EXCLUSIVE` and waits for it, so the query finishes (the reader's statement timeout, `QUERY_TIMEOUT`, bounds the wait). A run that read the old row and connects after the drop finds no table: its normal error (`query_rejected` or `source_unreachable`), and the next run reads the new row. The window is one request. No `lock_timeout` is added: the wait is bounded by the query timeout, and a drop that cannot finish is the orphan case above. An open dashboard keeps what it drew until its widgets reload; there is no push.
- **Memory.** Each in-flight replace or preview holds the file in memory (up to 50 MiB), like two uploads at once. The request rate limit applies as for every route; the preview adds no budget unit (no source query, no model).

### 7. Nothing is fixed; what the person then sees

The replacement writes no dashboard and no version. An affected widget runs, fails in the compile (`unknown_column`) or the database and answers `422 query_rejected`: the widget shows `E_QUERY_REJECTED` with its retry and its edit action, and each run is audited as `rejected`. A Filter widget on a missing column fails the same way; the widgets it targets are skipped by that filter (`column_not_in_table`) and keep running.

One consequence to say plainly: a dashboard that holds an affected widget cannot be **saved** as it is, because `PUT /dashboards/{id}` validates against the live schema (`invalid_dashboard`, `unknown_column`). This is already what happens when a PostgreSQL source's schema drifts. The way out is the one the owner chose: edit the widget (by hand or with AI, which validates against the new schema), or remove it.

### 8. The dialogs and the strings

Two dialogs in sequence, in the designer's types as the Dialog change (`dialog-notice`) builds them: `upload` (480 px, a `dialog`: choose the file; the analysis runs when a file is chosen, in the zone's `uploading` state; `dirty` is "a file is chosen", so a stray click on the scrim does not abandon an analysis) and `confirm` (440 px, an `alertdialog`: the designer's title, her sentence verbatim). The Figma `confirm` frame has no list; the owner asked for the dashboards and the affected widgets to be listed, so the lists use the dialog list of the deletion dialog (one bold row per title, six rows, scroll, keyboard focus, 100 cap, exact counts), not the inline bold run that the danger dialog uses for up to five titles: the list is also where the affected widgets are grouped by dashboard, and one form for both is easier to read. The main action keeps the label "Replace file" and the primary look (Figma: "a non-destructive decision"), also when widgets are affected: the list above it is the warning, and the button does not change shape or label with the data. Focus starts on Cancel in the confirm (the Dialog's rule for `confirm`, and right here too: the action cannot be undone), and on the file control in the first.

"Both dashboards on this source will read the new file." is the designer's frame example with two dashboards, not a fixed string (lead's review, 2026-11-17). The wording for other counts follows it ("The dashboard", "All N dashboards") and for none says there is nothing to read the file yet.

While the `PUT` runs, nothing can close the dialog (the screen's `onClose` ignores Escape, Close and the scrim, and both buttons are disabled): an aborted request does not stop the server, so a closed dialog could hide a replacement that still happens.

Notices: a failure is an `error` Notice; "The affected widgets changed" is a `warning` Notice, as "The dashboards changed" is in the deletion dialog.

### 9. The CSV hint and the extensions (decision 5)

The loader already detects comma, semicolon, tab and pipe (`DELIMITERS`, `detectDelimiter`), so there is no loader work. The changes are text and checks:

- Hint: "Comma, semicolon or tab separated. Up to 50 MB, 1,000,000 rows and 200 columns." The first sentence is the designer's wording; the limits stay because the person meets them in the errors. A trailing full stop follows the `FormField` rule. Pipe is not in the hint (it works, but nobody asked for it to be promised). If the Dialog change moves the line into the zone as the designer drew it ("Up to 50 MB · comma, semicolon or tab separated"), that text replaces this one there; the checks do not change.
- `accept=".csv,.tsv,text/csv,text/tab-separated-values"`; the client check accepts a name ending in `.csv` or `.tsv`, or either type. A `.txt` file is refused with the same message as a PDF.
- The server: `text/tab-separated-values` is accepted next to `text/csv` on the three CSV routes (otherwise a script with the right type gets `415`); the loader finds the separator from the file, never from the type or the name. The browser client keeps sending `text/csv` for both (a `.tsv` often has no type in the browser).
- The malformed-row message stops saying "separated by commas" and says every row must use the same separator (comma, semicolon or tab). The `415` text and the "not a CSV" text name `.tsv`.
- Applies to the upload and to the replacement (one `csvFileProblem`, one hint constant).

### 10. Docs

`docs/api.md` (two routes, content types, `affected`, `409` codes, the `kind`), `docs/security.md` (role, audit text, no egress, sandbox-only write), `docs/threat-model.md` (the CSV row: both types, the replacement is the same loader and the same roles), `docs/ui.md` (the menu, the two dialogs, the hint), `docs/install.md` (the sandbox line says the file can be replaced later; the hint), `CHANGELOG.md`.

## Dependency

The Dialog (`type` `upload` and `confirm`, `DialogFooter`, the Close button, `dirty`, Cancel first) and the `Notice` tones (`error`, `warning`) are specified by the change `dialog-notice` (the spec is on `main`, #220; the code is not built yet and the change is not archived). That change's `upload` dialog still holds the fields of today's Upload CSV "until `connect-postgres-structured` and `replace-csv-source` land": this change changes only that dialog's hint, `accept` and check (decision 9), nothing else of its fields. This change needs the Dialog in those two types and nothing more of it. If `dialog-notice` is built first (its Part 1, the design system, at least), tasks 3.x use its component. If this change is built first, task 3.1 adds only what the two dialogs need to the present `Dialog` (the Close button, right-aligned actions with Cancel first) in the form `dialog-notice` describes, so that it is not done twice, and uses the present `Notice` tones (`danger`, `warn`) until that change renames them. The order of the work is for the owner to set.

## Risks

- **Two parses of a 50 MiB file** (preview and `PUT`) and the memory of two requests at once: accepted, the same ceiling as the upload.
- **A header typed twice** (two columns with the same header get `_2`): inserting a column before a duplicate can move the suffixes and make a widget read another column. Rare; it shows in the preview as `added` and `removed` of the suffixed name.
- **The comparison is the validator's.** If a future validator rule rejects a widget for a reason unrelated to the data (not today: only the schema-aware codes are counted), the list does not follow. The codes are listed in the spec.
- **A big dashboard list**: the preview returns every dashboard of the source; the dialog caps the display at 100, the count is exact.
- **A lock on `audit`** while `0012` rebuilds the check; the table is small, as for `0010` and `0011`; noted in the changelog.

## Needs the owner's answer

1. **The `confirm` dialog lists dashboards and widgets, which the Figma frame does not draw** (it has two sentences). The list follows the deletion dialog. If the designer wants it drawn first, the dialog waits for her.
2. **`affected=N` is a count, not a digest** (decision 2).
3. **Focus starts on Cancel in the confirm.** The designer's note says Cancel for destructive dialogs and the first field for forms; this one is neither, but `dialog-notice` gives the `confirm` type Cancel, and the replacement cannot be undone.
4. **The table name is kept from the first upload**, so a replacement never renames a table and a file called differently does not matter. The person cannot change a table name (nobody could before).
5. **Which change builds the Dialog first**, `dialog-notice` or this one (Dependency). The two specs agree on the types, titles and tones; they overlap only on "Source row menu" (here: "Replace file" added; there: the danger item's icon on the right), which merge without conflict if the Dialog change is archived first.
6. **The hint keeps the limits** after her words. If she wants only "comma, semicolon or tab separated" under the zone, the limits would move to the error messages.
7. **The "error" look of the zone.** The designer draws the error inside the zone ("Couldn’t read this file" and a sentence, with "Choose another file"); `form-components` decided that the message is the line under the zone, and this change keeps that (the replace dialog reuses the same zone and messages). `dialog-notice` leaves it to this change; nothing here changes it. Say if the in-zone look should be built.
