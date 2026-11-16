## Context

The dashboard item calls the per-widget copy route once per non-Filter widget and joins the `forAi` strings. Each `forAi` starts with the opening line, then the `Request:` lines, then the widget. The filters live in the canvas (`DashboardCanvas` state, `activeFilters`), which is a child of the page that builds the header.

## Decisions

**Where the text is composed: in the browser, from the per-widget route, which gets additive `parts`.** The route's `forAi` is one string; the opening and the request lines could only be removed by matching text in the browser (the opening is "fixed text; the designer may reword it", a request is free text with newlines flattened), which breaks when either changes. A new `POST /dashboards/{id}/copy` would do the same job but adds a route, a role rule, an OpenAPI entry and the N schema reads moved to one request, for no new data. So the route answers `parts: { opening, requests, filters, widget }` beside `forAi`: `requests` are the `Request:` lines (generation requests), `filters` the applied sentences, `widget` the rest (edit instructions of that widget, title, what it shows, choices, SQL, source, schema). `forAi` is built from the same pieces and does not change. Redaction, samples and the role rule stay in the one function that builds both, so nothing is weakened.

**The filters line is the union of what the server applied.** The browser sends the chosen filters (`requestFilters`, as the inspector does) and reads `parts.filters` back. A filter on a hidden column, or one the server skipped, is never in it, so the line cannot say more than a per-widget text does. With none applied it says "No filters applied". A widget that got a different set than the union says so under its title ("Filters applied to this widget: ..." or "No dashboard filter applied to this widget"), so a filter that reached only some widgets is not read as applying to all.

**The filters reach the menu through a ref.** The canvas owns the values and the header is built by its parent. The canvas writes `requestFilters(active)` into a ref the page passes down, and clears it when it unmounts; the item reads it at click time. State would re-render the page on every filter change for a value only a click needs.

**Failures are classes, not messages.** A rejected request becomes a note with one of: not allowed, widget not found, query rejected, too many requests, server error, request refused, network error. The error body and message are never used (a message can carry what a source said).

**The clipboard.** `writeClipboard` calls `navigator.clipboard.write([new ClipboardItem({"text/plain": promise})])` synchronously in the click, the promise resolving to a Blob of the text; where `ClipboardItem` or `write` is missing it waits and uses `writeText` (jsdom and older browsers). It is in `useCopy`, so Copy link gets the same path. A rejected promise (every widget failed) is "Could not copy" and nothing is written.

**Left as it is.** Each widget block still carries the source name and the schema, so the schema repeats per widget. Removing that is a change to the text's content, not asked for here.

## Risks

`parts` is a second view of the same text; a test asserts `forAi` is unchanged and that `parts` holds no sample and no hidden column.
