## Why

"Replace file" of a CSV source works (`replace-csv-source`) but was never designed. The dialog does not say that the old data is deleted for good; the widgets that break are at the end of a long text; the list is gone after the replacement; and the broken widget offers Retry, which cannot help. The designer's issue #883 (https://github.com/sotream/paneloom/issues/883) redraws the two steps, the result, the broken widget and adds a marker on the Dashboards page.

## What Changes

- **Step 1 and step 2 of the flow** get her copy: an introduction, a "Replace file" button that is disabled until a file is chosen, a file line with row and column counts (and "now …"), "will keep working" / "will stop working" with the widgets by dashboard and the reason for each, the line "The current data will be deleted. This can't be undone.", "Choose another file", a danger "Replace file anyway" only when something breaks, "Replacing…" while it runs.
- **The result** is a `Notice` on the Sources page with no close button: success (gone when the person leaves the page), or a warning that stays until a reload, with a link per dashboard that opens it and scrolls to the first broken widget.
- **The broken widget** says "This column is missing" or "This column changed" with the column, and offers "Edit widget" instead of Retry (a viewer gets no action).
- **A marker** "2 widgets need editing" on the dashboard card, for people who can edit the dashboard.
- **API (additive, read-only toward sources):** the preview widgets carry `type`; the `200` of `PUT /sources/{id}/csv` carries `dashboards` (the broken widgets by dashboard); a widget run's `422 query_rejected` may carry `problem`, `column`, `received`, `allowed`; `GET /dashboards` rows carry `brokenWidgets` for editors.
- **Address:** `#/dashboards/<id>?widget=<widgetId>` scrolls to a widget and peeks it.

## Capabilities

### Modified Capabilities

- `source-screens`: the replace flow (MODIFIED, all scenarios kept) and the result Notice (ADDED).
- `source-replace`: preview widgets with `type`; the `200` with `dashboards`; the error a widget shows after a replacement.
- `canvas`: the missing/changed column states and "Edit widget"; the link to a widget.
- `widget-run`: the fields of a column-related `query_rejected`.
- `dashboards-api`: `brokenWidgets` on the list.
- `app-navigation`: the card marker.

## Impact

`packages/backend` (`api/replace.ts`, `api/sources.ts`/`csv-replace.ts`, `api/execute-widget.ts`, `api/dashboards.ts`, OpenAPI), `packages/frontend` (`ReplaceFile.tsx`, `replace-model.ts`, `Sources.tsx`, `messages.ts`, canvas error state, router, `DashboardCard`), `packages/design-system` (`DashboardCard` prop), docs, `CHANGELOG.md`. No migration, no write path to a source. Copy with dates, if any is added later, uses the single format of the open spec PR #882 ("4 Dec 2026"); this change has no date in its copy.
