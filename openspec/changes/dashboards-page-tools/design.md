## Context

Issue: [#878 Dashboards page: search, source filter, sort and count](https://github.com/sotream/paneloom/issues/878) (the designer, answered 2026-12-06; Figma PTD-Components, page "Dashboards & Sources": Default 853:8298, Search by widget type 853:8712, Search and source 853:9103, Source menu 853:9385, No results 853:9853, SearchField component 856:6172; the dark screens are to the right of the light ones). Built on "List page layout" (#744).

Her numbered items, and where they are written: 1-2 toolbar layout and spacing (`dashboards-toolbar` "The toolbar row", `app-navigation` "List page layout"); 3 placeholder, as you type, ignore case, each word must match something ("Search"); 4 what it looks in ("Search"); 5 the match line ("The match line"); 6 clear button and Escape ("SearchField"); 7 borderless Source and Sort with labels and values ("Source and Sort"); 8 Source lists only visible sources, A-Z, hidden with one ("Source and Sort"); 9 the count ("The count"); 10 no results with its copy ("No results"); 11 state kept, in the URL if easy ("The state is kept"); 12 the API, our call (decided below); 13 one page of 200 rows, the count and search cover all ("Every dashboard is searched").

## Decisions

**Decision (designer, #878): search looks inside widgets and the card says what matched.** Why: people remember what is on a dashboard, and equal names are allowed. Rejected: search by name only.

**Decision (designer, #878): no date filter.** Why: few people remember the exact date of a change, and the newest is first already. Rejected: a filter by the date of the last change.

**Decision (designer, #878): all dashboards on one page.** Why: pages get in the way of scanning. Rejected: a page size setting.

**Decision (designer, #878): Source and Sort have no border.** Why: three bordered fields outweigh the quiet thumbnails; search is the main tool here. Rejected: the bordered `FilterTrigger`.

**Decision (designer, #878): "Table" everywhere, also in Ask AI (now "Data table"); the inspector already says "Table".** Rejected: "Data table".

**Decision (designer, #878): below 640 px the search is at full width; then Source at the left and Sort at the right; the count on its own line under them.** Rejected: Source and Sort in a sheet (my alternative).

**Decision (designer, #878): no results with only a source: heading "No dashboards found", text "This source has no dashboards.", button "Clear source".**

**Decision (designer, #878): unreadable sources are one choice, last, named "Other sources" (there can be several); the card keeps "Another source".**

**Decision (designer, #878): the order after a rename.** The card stays where it is until the list is opened again or the sort changes. Why: the person is looking at that card and the focus returns to its title; a jump reads as if it disappeared. Rejected: moving it to the first place at once.

Confirmed as specced (her 1 and 7): a type match lists every widget of that type and a widget with no title shows as its type; SearchField is 32 px high.

## Engineering decisions

1. **Search and sort are client-side; the list rows gain the widgets' titles.** Her item 12 leaves it to us. Reasons: (a) the count "3 of 9" needs the whole visible list in the browser anyway; a server search would need a second unfiltered count; (b) the widget titles live inside `dashboard_versions.document` (JSON), so a server search needs a JSON scan or a new index and migration, and a new query surface to keep read-only and visibility-safe (`visibleDashboards` in the WHERE); (c) typing filters per keystroke with no round trip, as she specifies ("filters as you type"); (d) the data is small: a row is its layout cells and, now, up to 120 characters of title per widget. Cost: one additive `title` key per `layout` item (`layoutSummary` in `store.ts`, the row already reads the document), a larger list answer (bounded by 200 rows times the widgets of a dashboard; a few hundred KB at the worst, typically tens). Rejected: a separate `widgets` array (duplicates `layout`), `?q=` on the server. Ceiling and upgrade path: with thousands of dashboards the one-time read of all pages gets slow; then add a server `q` and `total` and keep the same toolbar.
2. **All pages are read before the list is drawn.** `GET /dashboards` pages at 200 (`next`). The page loops `offset=next` until `null`, sequentially, with one skeleton; a failure of any page is the page's existing error. Reason: item 13 (the count and search cover all rows) and no partial list that changes under a person who already typed. Not a "load more".
3. **The state is in the hash query, replacing the address.** `#/dashboards?q=…&source=<id>&sort=name`, defaults omitted. Her "if that is easy": it is: `parseHash` strips and parses the query, `Route` `dashboards` gets `q`, `source`, `sort`; typing uses the replace form of navigation (as `legacyTarget` does) so Back goes to the previous page, not through the keystrokes. Reload and a pasted link restore it; nothing in storage. Rejected: module state (lost on reload, and a link cannot carry it), `localStorage` (a person who set a filter would find it again days later and think dashboards are missing).
4. **The match rule is one pure function** (`dashboard-search.ts`): words split on spaces, each must be a case-insensitive substring of the name, the source name, a widget title or a widget type label; returns the matched widgets for the match line. Type labels are fixed: "KPI", "Line chart", "Bar chart", "Table", "Filter" (her list; the Ask AI panel and the canvas default title now say "Table" too, see 10). The line lists widgets that match a word the name and the source did not already match, so "sales" on "Sales overview" never adds a line, while "kpi" adds one.
5. **`DashboardCard` takes `match`** (a node under the meta line, `label` / `text-default`, one line, ellipsis); the match text is built in the page, not in the design system, because it needs the type labels and titles of the app.
6. **`SearchField` is a new design-system component; Source and Sort are a `quiet` variant of `FilterTrigger`** (no fill and no border at rest, `surface-hover` on hover and open) with its menu (`FilterMenu` rows with a check). Reason: one trigger family, the same keyboard behaviour and accessible name, and the rejected variant is the *bordered* one, so the borderless look is a variant, not a new control. 32 px (`size-control-m`), as she confirmed.
7. **The order is computed when the list is read and when the sort, search or source changes, not after a rename.** A rename sets the row's `updatedAt` and name in place but the page keeps the order it had (a stored list of ids); a reload, coming back to the page, or a new sort recomputes it. Name sort uses `Intl.Collator("en", { sensitivity: "base", numeric: true })`.
8. **The spacing change reaches Sources and the Activity tab.** She says "on every list page": one rule in "List page layout" and one CSS custom property; scenarios of Sources that stated 16 px are corrected in the MODIFIED requirement.
8a. **The back link keeps the last list address in memory only.** The "Dashboards" link of a dashboard page points at the address the Dashboards page last had (`lastDashboardsHash` in `router.ts`), so search, source and sort survive it; a reload of the dashboard page loses it (the spec stores nothing in the browser).
9. **A source the person cannot read.** The page already names such a dashboard's source "Another source" (`NEUTRAL_SOURCE`) on the card, searchable by that text. In the Source menu they are one choice "Other sources", last.
10. **"Table" for `DataTable`.** `widgetTitle` (`catalog/src/schema.ts` `TYPE_NAMES`), the canvas `titleOf` (`canvas/index.tsx`), the chat `TYPE_NAME` (`chat/model.ts`) and the tests that pin "Data table" change to "Table"; `chat-panel` "A row title names the widget" is modified. No prompt text carries this name (it is a display name), so no eval run; the implementer greps `prompt-builder` and `packages/model` for "Data table" to confirm. `copy.ts`'s own `widgetTitle` (Copy for AI) is not changed.

## Risks and edge cases

- The no-results `EmptyState` is drawn without the illustration so that it does not jump in while typing (`showIllustration` exists; its doc comment "no screen sets it" is updated).
- Narrow window (her answer): below 640 px the row wraps into three lines (search at full width; Source left and Sort right; the count), `space-2` apart.
- Rename/duplicate/delete interplay is in the spec ("The list after a change").
- Dashboards with a document that no longer reads are listed with no thumbnail and no widgets (`layout` empty): they match by name and source only.

## Open questions

None.
