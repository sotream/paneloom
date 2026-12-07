## Why

Issue [#878](https://github.com/sotream/paneloom/issues/878) (the designer's decision). The Dashboards page is a plain grid with no search, filter or sort: finding "the dashboard with a KPI card" means scrolling and comparing thumbnails, and equal names ("Sales overview" twice) look the same. This adds the toolbar row that "List page layout" kept for search and filters (#744).

Read on `main` (a566b078): `Dashboards.tsx` loads `GET /dashboards` (one page, `limit` 200, `next` ignored) and `GET /sources`, draws `DashboardCard`s in the server's order (`updated_at DESC, id`); rows carry `layout[].type` but no widget title; `EmptyState` already has `showIllustration`; the router has no query string; the toolbar row exists on Sources and Activity with 16 px to the list.

## What Changes

1. A toolbar row (only with at least one dashboard): search (320 px) and Source at the left, the count and Sort at the right. Toolbar to list `space-6` (24 px) on every list page, in place of `space-4`.
2. Search: "Search dashboards and widgets", as you type, case-insensitive, each word must match the dashboard name, source name, a widget title or a widget type; a match line on the card "KPI: Revenue, Orders".
3. Source (only sources with a dashboard the person can see, hidden with one; unreadable sources are one choice "Other sources", last) and Sort ("Last updated", "Name A–Z"), borderless.
4. The count "9 dashboards" / "3 of 9 dashboards", polite live region.
5. No results: the toolbar stays, an `EmptyState` without an illustration, "Clear search", "Clear search and source" or "Clear source" ("This source has no dashboards.").
   Below 640 px the row wraps: the search at full width, Source at the left and Sort at the right, the count on its own line.
6. Search, source and sort survive opening a dashboard and Back (hash query). A renamed card keeps its place until the list is opened again or the sort changes.
7. The type name "Data table" becomes "Table" everywhere (the designer): canvas `titleOf`, the Ask AI rows, `widgetTitle`.
8. API: each `layout` item of `GET /dashboards` gains the widget's `title`; the search and sort run in the browser over all pages read.

## Capabilities

### New Capabilities

- `dashboards-toolbar`: the toolbar row, `SearchField`, search, the match line, Source and Sort, the count, no results, kept state, reading every page.

### Modified Capabilities

- `app-navigation`: "Dashboards page" (the toolbar row, the match line), "List page layout" (a toolbar row on Dashboards, `space-6` to the list); every scenario name kept.
- `activity-log`: "The Activity tab" (`space-6` from the toolbar row to the list; every scenario name kept).
- `chat-panel`: "A row title names the widget" ("Table" in place of "Data table"; every scenario name kept).
- `dashboards-api`: a list row carries its widgets' titles (ADDED).

## Impact

`@paneloom/catalog` (`widgetTitle` "Table"), the canvas `titleOf` and the chat `TYPE_NAME` (`chat/model.ts`), design system (`SearchField`, a quiet `FilterTrigger`, `DashboardCard` `match`, the `EmptyState` comment "no screen sets it", stories, CSS spacing of the toolbar row on Sources and Activity), frontend (`Dashboards.tsx`, `api.ts` reading every page, `router.ts` hash query, a pure `dashboard-search.ts`), backend (`store.ts` `layoutSummary` adds `title`; the OpenAPI document and `api-contract` test follow). No migration, no new route or parameter, read-only. The date texts are not touched ("Updated 1 h ago" is a relative time; see `one-date-format`).
