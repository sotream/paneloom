# The app (frontend)

`packages/frontend` is a React 19 single-page app. The backend serves the built files at `/` (see
`STATIC_DIR` in `docs/configuration.md`) and the app talks to `/api/v1` and, to learn how people sign in, `/auth/config` (`docs/api.md`). There is no
router library: routes are hash links, so the server needs no fallback route.

## Screens

| Route | Screen |
| --- | --- |
| (sign-in) | in `token` mode an "Access token" field, masked, with a "Show token" button (the token lives in `sessionStorage` under `paneloom.token`, per tab); in `oidc` mode one button, "Sign in with <provider>", a link to `/auth/login` |
| `#/dashboards` | the Dashboards page: a card per dashboard (below) |
| `#/dashboards/new` | New dashboard: creates an empty dashboard on the source used last (the first one the first time) and opens it with the Ask AI panel focused (below); the address becomes `#/dashboards/<id>` at once |
| `#/dashboards/<id>` | a stored dashboard: the Ask AI panel on the left, the header (below) and the canvas. `new` is matched first; a dashboard id is a UUID |
| `#/sources` | list, connect PostgreSQL, upload CSV; an admin's row has a "⋯" menu with Delete source (below) |
| `#/sources/<id>` | tables and columns; sample values only when asked |
| `#/settings/general` | the theme (System, Light, Dark) and the model, read-only |
| `#/settings/data-privacy` | where your data goes (including "Category values: sent / not sent"), sample values, category values, columns to hide (an admin changes them; others see them) |
| `#/settings/access-tokens` | admin only: API tokens, created with a role and an optional expiry; the value is shown once in a dialog. For anyone else the tab is absent and the address shows "Page not found" |

**Old addresses.** `#/build`, `#/build/<id>`, `#/access` and `#/settings` of earlier releases keep working: the app replaces the address (`history.replaceState`, no history entry, so Back does not return to the old one) with `#/dashboards/new`, `#/dashboards/<id>`, `#/settings/access-tokens` and `#/settings/general`. `#/` and an empty hash go to Sources when there is no source yet, otherwise to Dashboards. The table is `legacyTarget` in `src/router.ts`; `test/router.test.ts` covers every old and new shape.

Every screen has one `main`, one `h1` (it takes focus after a route change), the `nav` "Main" and a
"Skip to content" link. Under 640 px the bar collapses behind a "Menu" button; the links, New dashboard, the theme toggle and the account menu are inside it.

## Top bar

Left to right: the brand, the links **Dashboards** and **Sources**, and on the right the primary **New dashboard** button (a link to `#/dashboards/new`; `editor` and `admin`, on every page), the **theme toggle** and the **account menu**. There are no links to Build, Settings or Access.

- **Active section.** The current section's link has `aria-current="page"` and a 2 px `accent-fill` line under it, not a filled pill. Dashboards, New dashboard and a dashboard belong to Dashboards; a source overview belongs to Sources; Settings and the not-found screen belong to none (no line). The line is one element that moves between the links over `--motion-duration-fast` (it is placed without a transition on load and re-measured when a web font changes the width of a link); with reduced motion it does not slide: it fades out where it was and fades in at the new link, over `--motion-duration-fast`.
- **Theme toggle.** A design-system `IconButton`: a moon in the light theme, a sun in the dark theme, with a tooltip and an `aria-label` that name the action ("Switch to dark theme", "Switch to light theme"). The choice is System, Light or Dark (`src/theme.ts`). Until the toggle is pressed it is System: no `data-theme` attribute and the tokens follow `prefers-color-scheme`. A press stores Light or Dark under `paneloom.theme` in `localStorage` (a per-browser convenience, never sent to the server; every read and write is guarded, and a browser that blocks storage still switches the theme for the life of the page) and sets `data-theme` on the root. Settings -> General has the three choices as radios; System clears the stored value. `initTheme()` in `main.tsx` applies a stored choice before the first paint. A switch is a cross-fade of the page over `--motion-duration-base` with `document.startViewTransition` where it exists, and a plain switch where it does not or with reduced motion.
- **Account menu.** A design-system `Menu` (menu button pattern, below) whose button shows the person's name (cut with an ellipsis, the whole name in a tooltip). Above its items, outside the `menu` role, it shows the name, the role, and in token mode (not a cookie session) "Signed in with an access token". Items: **Settings** (a link to `#/settings/general`) and **Sign out** (a menu item, no frame; the same sign-out as before, a cookie session goes to `/auth/logout`). "static token" is never a name: for the static token (`kind` `static`) the name is the role ("Admin"); a named API token or a person shows its own label. Until the session answers the button says "Account".

## Dashboards page

A card per dashboard (a CSS grid, at least 16 rem wide each): the **layout thumbnail** (design-system `LayoutThumbnail`: an inline SVG, `aria-hidden`, a rounded rectangle per widget at its place on the 12-column grid with the icon of its component, `border-strong` on `surface-sunken`, no title, query or data; its height follows the last row, between 36 and 81 units, so a very long dashboard is cut), the title (the card's link, stretched over the whole card), the source name, the widget count and the update time ("3 h ago", the full date in a tooltip). The data comes from `GET /api/v1/dashboards`, which carries `layout` and `widgetCount` for each dashboard and nothing else about the widgets. Hover: `border-strong`, `shadow-popover` and a lift of 2 px over the fast duration; with reduced motion no lift, the border and the shadow still change.

The card's **"⋯" menu** ("Actions for <title>") is a sibling of the link, not inside it (a button in a link is invalid and breaks the link's name); it is invisible until the pointer is over the card or focus is anywhere in it (always shown on a device with no hover). Items: Copy link (it says "Copied" in the item for 2 s and keeps the menu open); for an `editor` or `admin`, a divider and **Delete dashboard** (danger tone, trash-2 icon, last), which opens the existing confirmation. Its confirm button is the design-system danger `Button` (the label stays "Delete").

Empty states: no dashboards and no sources: "Connect data first" and a link to `#/sources`; no dashboards but a source: "No dashboards yet." and, for an editor, a New dashboard button (a viewer gets none).

## Dashboard page header

Above the canvas: a "‹ Dashboards" link back, the title (the `h1`), a metadata row ("Shop DB · 5 widgets · Updated 3 h ago") and on the right the **"⋯" menu "Dashboard actions"**. Items in order: Rename, Duplicate, Copy link, Copy for AI, Version history, a divider, **Delete dashboard** (danger, last). Rename, Duplicate and Delete dashboard need `editor`; an action the role may not use is absent, and with no editing actions there is no divider.

- **Rename** turns the title into an input (Enter saves, Escape or leaving the field cancels, 120 characters at most) and saves with the existing `PUT /api/v1/dashboards/{id}`: a new version of the same dashboard. A `409` says the dashboard changed meanwhile.
- **Duplicate** reads the dashboard and sends `POST /api/v1/dashboards` with the same `sourceId` and `dashboard` and the title "<title> (copy)" (the title cut so the whole is 120 characters at most); the copy is version 1 with no history and no stored request, and the app opens it. No new endpoint.
- **Copy link** copies the dashboard's address with the clipboard API and says "Copied" in the item for 2 s (no toast).
- **Copy for AI** copies the text "Copy for AI" gives for each widget (`POST /dashboards/{id}/widgets/{widgetId}/copy`, nothing is run on the source), Filter widgets left out, joined by a line `---`. There is no dashboard-level endpoint; this uses the widget ones.
- **Version history** opens a dialog that lists the dashboard's versions, newest first ("Version 3: Saved", "Version 1: Created from "..."", with the time); it is read-only (a widget's own History in its inspector can undo).
- **Delete dashboard** asks with the existing confirmation, deletes and goes to Dashboards.

### Sources: the row menu and deleting a source

An `admin`'s source row has a "⋯" menu named "Actions for <source name>" (editors and viewers see no menu): View data, a divider, and **Delete source** (danger tone, `trash-2`, last). Delete source opens an alert dialog titled "Delete <source name>?"; focus starts on Cancel, Escape and Cancel close it without a request, and focus returns to the "⋯" button. The dialog loads the dependents with `GET /api/v1/dashboards?sourceId=` (the button is disabled meanwhile, and stays so if the load fails, with "The dashboards of this source could not be loaded."). With dashboards it says "3 dashboards use this source and will be deleted too:" ("1 dashboard uses this source ...") and lists their titles (six rows show, the list scrolls and takes keyboard focus; at most 100 titles, then "and M more"); with none there is no sentence or list. A CSV source adds "The uploaded data is removed too." The confirm button is the danger `Button`: "Delete source and 3 dashboards", "Delete source and 1 dashboard", "Delete source" for none. The request is `DELETE /api/v1/sources/{id}?dashboards=N` with the number of dashboards shown; on `409 dashboards_changed` the dialog shows the new list and count with "The dashboards changed. Check the list and confirm again." and nothing is deleted; a `404` counts as already deleted. The sentence, the list and the CSV note are the dialog's `aria-describedby` text, read before the buttons.

Copy for AI and Version history are not in the designer's list. Today the app has them only per widget (in the inspector); the dashboard menu offers them for the whole dashboard, above the divider, and they are for her to confirm. The page is `Dashboard` (`src/screens/Dashboard.tsx`) for both `new` and a dashboard (so a dashboard that was just built stays on screen when the address changes to its own); the header is `src/screens/dashboard-header.tsx`. A stored dashboard has no build form.

## Page transitions

The top bar does not animate on a route change. The content under it (`RouteView`, `src/route-view.tsx`) fades out over `--motion-duration-fast`, then the new content fades in over `--motion-duration-base` with a 4 px rise (the keyframes of the design system's `motion.css`; the content of the screen, its title included, is what fades: the bar is the part that stays). With reduced motion the entry is a fade over fast with no rise. A dashboard that was just built does not fade (the address changes inside one page: `new` and a dashboard are one page for the transition, and so are two dashboards). Where the tokens are not loaded (a unit test) the durations read as 0 and the content changes at once. `test/page-transition.test.tsx` and `test/shell.test.tsx` ("the top bar stays mounted") cover it.

## The Ask AI panel

On a dashboard page, and on a new empty dashboard, the left side is the **Ask AI** panel (`src/chat/panel.tsx`, built from the design system's `ChatPanel`, `ChatLog`, `ChatMessage`, `ChatSteps`, `ChatSummary`, `ChatOptions`, `ScopeChip` and `MessageBox`). It replaces the Build form and the inspector's Refine field: one conversation per dashboard builds it and changes it, the same for everyone who can open it (the server keeps it, `GET`/`POST /api/v1/dashboards/{id}/chat`, [api.md](api.md)).

- **Shape.** A `complementary` region named "Ask AI" (by its header), 340 px wide, under the app header and as tall as what is left of the window, sticky while the page scrolls. The header has "Ask AI" and a collapse button (`aria-expanded="true"`). The collapse is a 48 px strip with one icon button, "Open Ask AI" (`aria-expanded="false"`), and a dot ("New answer") when an answer arrived while it was collapsed; the dot goes when it is opened. The width changes over `slow`, `standard` and the canvas widens with it; the content fades in over `base`. Under reduced motion the width changes at once and the content fades in over `fast`. The choice is kept in `localStorage` (`paneloom.chat.collapsed`; every access is guarded, and the page works with storage blocked).
- **Under 1024 px** the panel is a sheet: a full-width layer under the app header, opened by an "Ask AI" button fixed at the bottom left and closed by its Close button and when a message is sent; the button shows the "New answer" dot. A new dashboard opens the sheet on its box.
- **States**, on the region as `data-state`: `new` (the dashboard has no widget and no message: "Describe the dashboard you want", the source select and suggestions), `idle`, `thinking` (the message sent and one working step, a pulsing dot) and `error` (a sentence and Retry or Send again). A viewer sees the log and, instead of the box, "Your role can read this conversation but not write to it."
- **The log** is `role="log"`, `aria-live="polite"`, named "Conversation"; a new message does not move focus. The person's messages sit on the right on `surface-sunken` (a message written by someone else carries the label of its author); an answer is plain text. A message that is new (not one loaded with the page) appears with a fade and a 4 px rise (`base`, `enter`), and only the fade (`fast`) under reduced motion. A change answer shows its **steps** ("Read your request", "Built and checked N widgets", "Saved version V": things that did happen; the server answers once the turn is done, so there is no streaming; a pulsing dot while the turn runs becomes a check, and the dot only fades under reduced motion), a **summary** with one row per widget changed (`Added` or `Replaced`, the title) and **Undo**. Hovering a row (or focusing it) highlights that widget on the canvas for as long as the pointer stays (the `widget-animations` highlight, held; the widgets a turn changed are also washed once, `accent-wash`, as before). If pinned fields were put back, the answer lists them. A clarifying question shows its 2 or 3 options as buttons; choosing one posts it as a normal message (the buttons are only on the last message). A text answer is text.
- **Undo** (editors) is `POST /revert` to the version before the turn; only the last turn has it (an older turn's Undo is not offered, there is no redo), and it is offered only while the dashboard is still at the version that turn stored (after any later change it is gone, and an undone turn says "Undone"). **Removal**: a proposal lists the widgets with **Apply**; nothing is removed until then; Apply saves the dashboard without them with `PUT` and `baseVersion` (a Filter that targeted only removed widgets goes with them, one that targeted others loses just those targets) and the answer says "Removed" once none of the widgets is on the dashboard.
- **A stale turn**: `409 version_changed` shows "The dashboard changed" and **Send again**, which loads the current dashboard and conversation and sends the same message on the new version (nothing was stored). A failed answer (`200 { status: "failed" }`, nothing stored) or a network error shows a sentence and **Retry**.
- **The box**: a labelled textarea ("Message to Ask AI") that grows to 8 lines (160 px) and then scrolls; Enter sends, Shift+Enter adds a line (an Enter that confirms an input-method composition does nothing); an arrow send button sits inside the field (off while empty or while a turn runs) and under it the source and the sentence "Your request is kept with the dashboard and is visible to everyone who can open it." At most 2000 characters. Escape in the box does not close the panel.
- **The selected widget.** A click on a widget's body, Show query or Edit makes it the scope: the card shows as selected, the chip above the box names it ("Sales by category ×", the × clears it) and a message carries `widgetId`, so only that widget changes (pinned fields restored). With no scope a message may add, replace or propose removing widgets. A scope whose widget is gone is dropped.
- **New dashboard.** `#/dashboards/new` creates the empty dashboard (`POST /dashboards` with `widgets: []`, titled "Untitled dashboard") on the source used last (kept in `localStorage`, `paneloom.chat.source`; the first source otherwise), replaces the address and puts the person in the box. The first state has the source select and up to four suggestions built from that source's column names (`GET /sources/{id}/suggestions`; a click puts one in the box, it does not send). Choosing another source before the first message deletes the empty dashboard and creates another on that source (the source cannot change afterwards). A dashboard left with no message stays: it is listed (with an empty thumbnail), can be opened and deleted. With no source, the page says to connect one and creates nothing; a viewer is told they cannot build.

## Roles

The app reads the role from `GET /api/v1/session` and hides what the role would be refused (the server decides in any case; a `403` shows a fixed sentence). The Ask AI box says under it that "Your request is kept with the dashboard and is visible to everyone who can open it." (the request is part of "Copy for AI" for every role). A `viewer` has no New dashboard button and no way to build, ask AI, rename, duplicate, delete, connect or change anything; an `editor` also builds, edits, renames, duplicates and deletes dashboards; an `admin` also manages sources, settings and tokens, and sees the Access tokens tab. Until the session has answered, the role is unknown and nothing is hidden, except the Access tokens tab, which asks for nothing before the role is known (it is absent for a role that is not admin, and its address is "Page not found"). With a cookie session (`oidc` mode) the app sends `x-paneloom-csrf` on changes, keeps that value in memory only, and Sign out goes to `/auth/logout`.

## States of the canvas

Each widget shows its own state: loading (skeleton), ready, empty, truncated ("Showing the first N rows"),
error with "Retry", slow ("Still running..." with "Cancel"), cancelled, low confidence (confidence below
0.6). The Ask AI panel has its own states (below). Widgets run one request each, at most 4
at a time, in layout order. Filters are drawn in one bar above the grid (the grid does not draw them, and a row that only a Filter covered is closed): a `select` is a menu that applies at once ("All" clears), a `multiselect` a popover with "Select all", a draft, "Clear" and "Apply", a `date_range` the date filter: a trigger that says "Per widget" with no value, and a popover with presets (Per widget, Last 7, 30 and 90 days, This month, Last month, This quarter, Year to date, counted from the viewer's own day and applied by one click) beside a one-month calendar (Monday first, six rows, the data's bounds under it, days outside the data subtle but choosable) and a footer: a custom range is two clicks and "Apply", a click before the start swaps the ends, "Cancel" and Esc change nothing; the value is view state and only `from` and `to` are sent, whose value REPLACES the period the AI chose in every widget that has a date (on the widget's own period column; a widget with no period but the Filter's column is filtered on it; any other widget says "Not filtered by <label>"), so the header period, the period-outside-data state (also for a card whose range lies wholly outside the data: its count of 0 is not shown, the bounds say it; and with no "Widen to last 90 days" or "Change period", since the period is the filter's) and the Query tab's Period show the range that ran, and a KPI card then shows the measure over the whole range against the previous period of the same length (a card with no date filter keeps its last bucket and the one before). Values are in the natural order of their column: an enum column in its enum order (read from `pg_enum.enumsortorder` when the schema is read and carried by the run result as `enumOrder`; it is not sent to the model), numbers by size, dates in time, booleans false then true, other text alphabetical with numbers by size and case ignored; "(No <label>)" is last (`select` only). The same rule orders a bar chart's "Natural order" in Sort by: the direction toggle reverses it, categories with no value stay last, and a chart sorted by its measure keeps the order of its rows; a filter whose run has no values says "No values" or "Loading" and is disabled. A Filter runs ordered by its column, A to Z, whatever order its stored query has (the stored query is not changed), and asks the source for one value more than its limit to tell whether the list is cut: the SQL in the Query tab and in Copy SQL therefore says `LIMIT` one above the Limit row, `ORDER BY ... ASC` and `SELECT DISTINCT`. At most the limit is listed; when the extra value came the run says `truncated` and the menu or popover ends, under a divider, with a quiet note, "Showing first 50 values, A–Z" (a note, not an option; the trigger does not change). There is no search in the list yet. A Filter's limit is the one the model chose (50 in the examples); the owner decided to leave that default as it is. Each filter has a pencil, "Edit <label> with AI", that opens its inspector. On the right of the bar: "Applies to N of M widgets" (over the filters that have a value, the widgets they target and the ones the server applied one to; nothing is shown while no filter has a value) and "Reset". Dashboard filters run on the server: a choice in a Filter widget re-runs its targets (all widgets when it has no `targets`) 300 ms after the last change, sending only the filter's id and the value
(a select's no-value option is sent as `null`; a multiselect has no such option; a date range the wrong way round is not sent), cancelling runs still in flight and running at most four at a time. The server
applies the condition wherever the widget's table has the filter's column, even when the result does not, and says what it applied; a widget it could not apply a chosen filter to shows "Not filtered by <label>" in its header (several: "Not filtered by Stage, Owner"; a tooltip on that line, on hover and keyboard focus, gives one reason per filter: "No <label> column in this table", "<label> is a date here, the filter is a list", "<label> isn’t in this widget’s data" (said for a redacted column only: the server applies a filter even when the result does not list its column); the widget is not dimmed; a widget the filter does not target shows nothing) and is not run again for that filter if its table has no such column or the column is hidden. "Applies to N of M widgets" appears under the control once a value is chosen. A
result a filter emptied says "No data for this widget." inline. Query details shows a "Dashboard filter" row ("Stage is won") besides the widget's own filters, the SQL is the SQL that ran, and Copy for AI and
Copy SQL carry the chosen filters. A run that fails (a rate limit, a timeout) shows that widget's error and Retry, never its old rows under the new filter. The choices are view state: not saved, not stored. "Show query" and "Edit with AI" open the widget inspector (below); "Undo last change" reverts to the version before the last change (kept until you leave the screen).

### Motion on the canvas

Tokens only (see [design-system.md](design-system.md#motion)). `src/canvas/motion.ts` holds the logic that is not CSS:

- **Appear and stagger.** The first time a widget has data its content fades in and rises 4 px (`useEnter`: `rise`); widgets that have data and no step yet in the same render get the steps 0, 1, 2, 3, 3, 3 in layout order (`staggerSteps`, kept in a ref, never stored), and the shell sets `--stagger-index`. A widget that becomes ready later starts at 0. After a new query (a filter, a refine, a retry) the widget shows its loading state as before and the new data only fades in (`fade`, no rise, no stagger). A widget with data is never held back.
- **Chart first draw.** Each widget frame has a flag `drawn` (a ref: not stored, gone with the widget). The line chart (its dashed incomplete-bucket segment with it) is revealed left to right and the bars grow from the axis only for the first chart that has data (`useDrawOnce`); a new query, a filter, a refine, a sort, a switch to the table and back, or a resize does not draw again. A table and a KPI have no draw or growth and appear like any widget (fade and 4 px rise); a KPI value never counts up.
- **Chart and table** cross-fade (`ViewSwap`): the old view is a picture (`aria-hidden`, `inert`) out of the flow until its fade ends; no query is run. A sort of the bars with no new query moves each bar (design-system `BarChart`); in this app a sort in the Edit tab changes the widget's query, so it takes the loading path and the new data fades in.
- **Inspector.** It slides in from the right (slow, standard) while the canvas padding shrinks over the same time and curve (the one allowed layout animation; the widget grid never animates its own size or position); it leaves with a fade over fast, `inert`, staying mounted until the animation ends. In the sheet form (narrow windows) it scales from 0.98 to 1. Focus goes back to the opener at once.
- **Dialog.** The scrim fades in and the dialog scales from 0.98 to 1 and fades in over slow. On close the scrim and the dialog fade out together over fast with the exit curve (reduced motion: the same fade). The six call sites unmount `Dialog` themselves, so `usePresence` has no component left to keep: `Dialog` clones its element when it unmounts (`data-state="closed"`, `inert`, `aria-hidden`; form values copied) and removes the clone on `animationend`, `animationcancel` or after 300 ms. Focus goes back to the opener at once, not after the fade; the clone is out of the accessibility tree and takes no focus or click. Where nothing animates (no stylesheet) there is no clone.
- **Highlight.** `useHighlight` starts the wash when a widget changed through the chat shows its new data: in, held `HIGHLIGHT_HOLD_MS` (1200 ms) after the fade-in ends, out, then nothing. A chat turn washes the widgets it added or replaced (`washed` on the canvas); a hovered summary row of the Ask AI panel holds the wash while the pointer stays (`useHighlight(trigger, ready, held)`: no timer while held, the fade out starts when the pointer leaves). It is separate from the selected state.
- **Reduced motion.** No movement anywhere; every fade runs over fast; a switch of view or a new first appearance is a cross-fade; the canvas width changes at once.

### Widget header icons

The icons that change the view in place come first, then a 1 px divider (`role="separator"`), then the icons that open the inspector: **Show as table**, divider, **Show query**, **Edit** (tab order follows). The divider is drawn only when both groups are present (a KPI card has Show query and Edit and no divider; a viewer's chart has Show as table, the divider and Show query). This replaces the order of 13 to 14 November. The app has no sort icon in the header today (a sort is the inspector's "Sort by" select), so the first group holds Show as table only; a sort icon joins it, before Show as table, when there is one, and `WidgetShell` needs no new rule for it.

### Widget inspector

"Show query" opens a 400 px panel for the widget (Query tab), "Edit" opens it on the Edit tab; a viewer has only the Query tab. The widget gets the
selected state; its Show query button carries `aria-expanded` and its Edit button `aria-pressed`. Clicking the card of another widget, or its Show query or Edit
button, switches the panel to that widget and keeps the tab; a click on a control inside a card (Retry, a filter, a sort) does not. The close button or
`Esc` inside the panel closes it and gives focus back to the button it was opened from; if the widget disappears (a chat turn, an undo, a delete
elsewhere) the panel closes and focus goes to the screen heading. The header reads `<component> · <period or "All time">`.

The inspector is on the right. It sits beside the canvas (the canvas shrinks by 400) only while the canvas would keep at least 960 px with it: the window width, minus the Ask AI panel
(340 px open, 48 px collapsed, nothing under 1024 px), up to the page's 1400 px maximum, minus the page's 32 px of padding, minus the inspector's 400 px, must be 960 or more, which is a
window of 1732 px with the panel open and 1440 px with it collapsed (`pushFrom` in `src/chat/model.ts`). Narrower, and from 640 px, it floats over the canvas on the right with
`shadow-popover`, no scrim and not modal, and the canvas does not shrink for it. Under 640 px it is a full-screen modal sheet that traps focus. The grid goes by the width of the canvas, not of
the window: 960 px and up has 12 columns, 600 to 959 has 6, below 1. With the panel open at 1440 the canvas is 1068 wide and keeps 12 columns.

An empty run (no rows) is the shell's `empty` state, not a new state: its title names what was asked (`emptyTitle` of the catalog: "No leads from 1 to 28 Feb 2025 where
stage is won"), its subline says what the data holds ("Data covers Jan–Mar 2026", from the run result's `dataBounds`, month granularity; absent without bounds) and its
action "Change period" (offered when the query has a period; viewers too) opens the Query tab with the Period row of Choices focused (its "Change" button, or its text for
a viewer). When the period lies wholly before or after the data's bounds, the state is centred: "This period is outside the data" and "Data covers 3 Jan – 25 Mar 2026." (day granularity, the year once when both dates share it), with the same "Change period" in the footer. When the widget has a `periodReading` (the model's reading of a period the request left open) the subline continues "AI read “February” as 2025."; `#151` says a person's change of the period drops it, but there is no direct path for that today (the Query tab's "Change" only writes a note for the model, whose replacement widget has its own reading or none), so no code drops it; a future direct period edit must. A result narrowed to nothing by a dashboard filter keeps its inline text, and a Filter widget is never empty. Under a widget, from the run result: a line chart
with week, month, quarter or year buckets says "Last week is partial · data until 25 Mar" (also "First month is partial · data from 14 Jan"; a DataNote, besides the chart's own dashed segment and hollow point), and a widget whose sum or avg field has missing
values says "<missing> of <total> <table> have no <field>" (the KPI card's note; a DataNote under a chart or table; at most two fields).
A widget that counts rows says "<Column> repeats: <rows> rows, <distinct> distinct" for an id-like column that repeats, and one with an avg (else sum) field says
"<count> <table> have <field> of 0 or less" (sum: "have a negative <field>"). At most two such data-quality notes per widget, in the order non-positive, missing,
repeats for an avg and missing, repeats, non-positive otherwise; the partial-buckets note is separate, and a KPI card shows one line. They are for people only: not sent to a model, not in Copy for AI, not audited.

The Query tab, top to bottom: "Copy for AI"; **Choices** ("What AI decided and what you set. Check these first."; "Nothing to check here." when there is
no row): the stored assumptions, the generated direction lines (a KPI card, and each delta column of a table) and one "<field>: <value>" row for each pinned
Title and Sort, from `choiceRows` of the catalog, and for a widget with a period a derived "Period: <Field name>, <dates>" row ("Period: Created at, 1 to 28 Feb 2025"; source AI; its "Change" puts the sentence in the Ask AI box). Each row has a `ChoiceSource` badge: "AI", or for a choice a person made (a path in the widget's `pinned`,
including a pin pressed on an unchanged AI value) a filled pin and "You", "Set by <name>" for another person, "Set manually" when no one is known (read from
`GET /dashboards/{id}/widgets/{widgetId}/choices`, only asked when the widget has pins; a person's badge waits for the answer). For editors every row has "Change":
an assumption puts `Change this: "<note>". Instead: ` in the box of the Ask AI panel (the widget becomes the scope, the box takes focus, and under 1024 px the sheet opens), any other row opens the Edit tab with the matching Settings field focused;
Query details (Source,
Period, Filters, Aggregation, Grouping, Sort, Limit and the Result row count, from `queryDetails` of the catalog and the last run); SQL (the SQL of the last
run, collapsed to 5 lines with "Show full query · N lines", and "Copy SQL"); Parameters; and the read-only note. Without a successful run, SQL and Parameters
read "Run the widget to see its SQL.". "Copy for AI" and "Copy SQL" ask the server for the texts when clicked, so they always belong to the current version
([api.md](api.md)); a refused or missing clipboard shows "Could not copy. Select the text and copy it by hand.".

The Edit tab (editors only), top to bottom (a change in words is made in the Ask AI panel; there is no Refine field):

- **History**: the latest 20 versions of this widget, newest first, each with its text on the left and "<who> · <when>" on the right ("You · now", "AI · 6 min ago"):
  `Created from "<request>"` (AI), `Set "<value>"` (a manual field change), `Pinned "<field>"` / `Unpinned "<field>"`, `Refined: "<request>"` (an AI change of this widget, through the panel or the earlier Refine field),
  `Undid "<field>"` / `Undid the AI edit`. The header row has Undo (the `undo-2` icon, named `Undo: <latest entry>`). Undo is a forward save of this widget only, from the
  version before its latest entry (`GET /versions/<n-1>`, then the ordinary `PUT` with `baseVersion`); it works after another widget changed and touches no other widget;
  it is disabled ("Nothing to undo.") when the latest entry is an undo or the creation, and absent while the history is empty ("No changes yet."); there is no redo and no Undo of an older entry.
- **Settings** ("Apply at once. Edited fields are pinned, so AI won't change them."): Title (every widget; a `Filter`'s is its label), "Which change is good" (a
  `SegmentedControl`: a KPI card, and one row per delta column of a table), Sort by (a select of what to sort by, plus an icon toggle for the direction, whose tooltip says it: "Highest first" / "Lowest first" for a measure, "Descending" / "Ascending" for a category; a bar chart offers its measure, its category and "Natural order", which hides the toggle; a table its measures and dimensions. Sort by writes `query.orderBy`; a bar chart also gets `categoryOrder` `value_desc` for its measure descending and `natural` for the rest; a table also gets `props.sort`); fields a type lacks are hidden. Each field has a pin toggle right after its label (`aria-pressed`, name
  "Pin <field>", tooltip "Pinned: AI won't change this" / "Not pinned: AI can change this"). A change is one save that also pins the field (at most 8 pins on a
  widget); pressing the pin on an unchanged field pins its value; unpinning removes only the pin. A `409` reloads the dashboard.

The line chart is the design-system `LineChart` with a "Show as table" icon button in the widget header, before Show query and Edit (view state, `aria-pressed` while the table is shown; the glyph is provisional). The widget body is measured and the chart draws at those pixels: one series has no labels; two to four series
get end labels when the body is at least 560 px wide and a legend above the plot otherwise; a widget of at most three rows (4x3), or a body under 110 px, draws the first series with two ticks per axis and says "Showing 1 of N series". At most four series are drawn
(`data-series-1` to `data-series-4`); a fifth and later are left out with "Showing 4 of N series". `showLegend` and `variant: "area"` are accepted and draw a plain line. Dates on the axis read "12 Jan"; the year is written only on the first label and where it changes ("29 Dec 2025 … 5 Jan 2026"), and not at all inside one year; when both ends are partial the note reads "First and last weeks are partial · data 3 Jan – 25 Mar"; hovering a point, or Tab and the arrow keys, shows a crosshair and a tooltip with every series' value, and "Partial week · data until 25 Mar" on a partial end. Text from the model or the data is always rendered as
text, never as HTML. Failures show fixed sentences (`src/messages.ts`); raw server text, URLs and SQL never
reach the screen except the SQL of a successful run in the inspector's Query tab.

The widget frame is the design-system `WidgetShell` and the KPI body is the design-system `KpiCard`.
State mapping: no result yet or loading is `loading`; loading for 3 s or more is `slow` ("Cancel query");
error is `error` with the code and sentence below; ready with confidence below 0.6 is `low_confidence` (the
shell hint carries the cue); ready otherwise is `ready`. The shell has no cancelled state: a cancelled
widget is `empty`, centred, with the title "Query cancelled", the detail "You stopped it after 4 s." (whole seconds of the run, at least 1; "You stopped it." when it had not started) and "Retry" in the footer. It never shows rows of an earlier result (a re-run for a changed filter that is cancelled included), and cancelling the refine form ("Edit with AI") only aborts that request: the widget and its data stay as they were. "Show query of <title>" carries `aria-expanded` and works without a result
(the details and "Copy for AI" need only the widget); "Edit <title>" is shown to editors and carries `aria-pressed`. The KPI card reads its rows in time
order, oldest first, when the query has a dimension with a time bucket (whatever order the query returned them in; without one, in the order returned). It gets the
last row as `current`, the row before it as `previous` and the numeric values as the sparkline series (two
rows or more). `polarity` is the widget's and the change is neutral when it is unset; the comparison label is not set because the widget props do not carry one.

The bar chart and the table are the design-system `BarChart`, `DataTable` and `DataNote`; the mapping is the pure
module `src/canvas/data-widgets.ts`. Rows are read as the run returned them, after the canvas filters.

- Bar chart: the category is the one dimension, the value the first measure, formatted with `yFormat`. `value_desc` (default) sorts
  largest first and keeps `top` (7 when unset) with `foldOther`; a `summable` widget sums the rest into one "Other · M categories" row,
  last. `natural` keeps the order of the query and folds and cuts nothing, with no note. The note says "Top 7 of 16 categories; the rest
  summed as Other" (summable) or "Top 7 of 16 categories", with "Show all"; "Show all" switches the same widget to a table of every fetched row (headers are the aliases, the measure in the chart's `yFormat`) with the note "All 16 rows" and "Show as chart" to go back.
  Every chart has one table view, the same for a line and a bar chart: the design-system table of every fetched row at the widget's full width, the date or category as left-aligned text and the measures right-aligned in the chart's `yFormat`, the note "All <n> rows" and "Show as chart" (the header button and "Show as chart" clear the same state). It stays inside the widget's height, out of the flow, so its rows never make the grid row taller: the rows scroll inside, under a sticky header, with the note below. The scroll area is a focusable region named "<title> table" (`scrollLabel` of the design-system `DataTable`; a keyboard reaches every row, with the focus ring); the `DataTable` widget's own fit-rows behaviour is unchanged. In every chart table (a line chart's "Show as table", a bar chart's table and "Show all") a bucketed date reads like the axis with the year always written (the header of a week bucket's date column is "Week of"): "1 Dec 2025" (a week by its start day), "Dec 2025", "Q4 2025", "2025", an hour "1 Dec 2025, 14:00"; the `DataTable` widget and the Query tab keep ISO text. The header has the same "Show as table" icon button as a line chart (before Show query and Edit, `aria-pressed` while the table shows); it and "Show all" are one view state of the widget, so either one opens the table and either way back closes it. A short bar chart has the button too and lists the same rows.
- Table: headers are the column `label`. Cells by column type with the catalog formats and no unit; `date` uses the bucket of its dimension;
  a missing value is a dash. A `delta` cell gets `{ current, previous }` from its `field` and `previous` columns (a missing previous shows no
  comparison). A cell of the `threshold` column is marked only when strictly above or below `value`. A header click sorts every fetched row
  (`nextSort`, `sortRows`, missing values last; a delta sorts by `current - previous`). The body is measured with `ResizeObserver` and
  `visibleRowCount` rows are shown (all while the height is unknown). The note is always shown: "7 of 25 rows · sorted by MRR, $, highest first".
  "Show all" shows every row and the body scrolls inside the widget; "Show fewer" goes back. There is no pager.
- The sort and "Show all" are `useState` of the widget: not saved in the dashboard (no version, no Undo), not sent to the
  backend, not in the URL, `localStorage` or `sessionStorage`. They are lost on reload and when the widget's props change; a filter does not reset them.
- The empty, loading, error and truncated states are those of the shell and the canvas, as before.

## Widget error codes

A widget that fails to run shows a short code beside a fixed sentence, never raw error text
(`widgetErrorCode` in `src/canvas/error-codes.ts`). Any code not in the list, or none, is `E_UNKNOWN`.

| Code | Backend code | Sentence |
| --- | --- | --- |
| `E_QUERY_TIMEOUT` | `query_timeout` | The query took too long. |
| `E_SOURCE_UNREACHABLE` | `source_unreachable` | The data source could not be reached. |
| `E_QUERY_REJECTED` | `query_rejected` | This query can't be run on the source as it is. Try editing the widget. |
| `E_RATE_LIMITED` | HTTP 429 | Too many requests. Wait a moment and try again. |
| `E_UNKNOWN` | anything else | This widget could not load. |

## Theme and contrast

The colours, spacing, type and layout variables are the designer's tokens (`packages/catalog/tokens/export/`), turned into CSS at build time for the light theme and the dark theme (by `prefers-color-scheme`, or `data-theme`). The frontend defines no colour, type or space value of its own, and its stylesheets use only variables that exist in the export; `test/theme.test.ts` fails and names a variable that does not. The design-system stylesheet and the self-hosted Geist fonts are loaded once in `src/main.tsx`. The dialog scrim is the one literal colour, because the export has no token for it.

`test/theme.test.ts` also checks that text on a surface has at least 4.5:1 contrast in both themes, for the pairs `text-default`, `text-muted` and `text-subtle` on the canvas and the default surface, `accent-text` on both, `text-on-accent` on `accent-fill`, `status-error` on both surfaces, and the favourable and threshold data colours on the default surface. Links in the main navigation use `text-muted` and the current one `text-default` with a 2 px `accent-fill` line under it (no pill); the account menu, the theme toggle and the cards use the same tokens. A failing pair is reported by token names, to the designer, not fixed in code. Borders use `border-strong` on controls (1.9:1 on the canvas in the light theme, below the 3:1 that WCAG asks of a control boundary: reported to the designer) and `border-default` for dividers.

Chart series use `--data-series-1` to `--data-series-5` and are also told apart by pattern and legend, so colour never
carries meaning alone.

## Security rules for the build

- No request leaves the origin. The built files hold no URL except XML namespace constants and React's
  error-decoder text (strings, never requested); `test/build.test.ts` enforces this.
- The page is served with a strict CSP: `default-src 'none'; script-src 'self'; style-src 'self'; img-src
  'self' data:; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors
  'none'`. So: no inline `<style>`, no inline script, no `style` attribute written as HTML (React sets styles
  through the CSSOM, which the CSP allows). Anything added later, including group 5, keeps to it.
- The access token, the CSRF value, new API tokens (after their dialog is closed) and connection URLs are never written to the DOM, the URL or `localStorage`.

## Forms

The fields are built from the design system's `FormField`, `TextField`, `PasswordField`, `FileDrop` and `Switch` (see [design-system.md](design-system.md)); `src/ui` wraps them so a screen reads `<TextInput label help error required />`.

- **Wrappers.** `TextInput`, `PasswordInput` (`autoComplete` is required; `noun` is the word in "Show password" / "Show token"), `TextArea` and `SelectInput` (the native element with the class `pl-field-native`, the same border, radius, ring and error look as `TextField`), `FileInput` (`FormField` + `FileDrop`; `file`, `uploading`, `onFiles`, `onCancel`) and `Switch` (the design-system one). Every wrapper takes `label`, `help`, `error`, `required` and `optional` and the native attributes (and `ref`). `required` is `aria-required` (no asterisk), `optional` adds " (optional)" to the label, a select that always has a value gets neither. The error replaces the hint on the same line and is not a live region. `Checkbox` keeps its own markup, for a value saved with a form's button.
- **Validation** (`src/forms.ts`, `useFormPolicy`, one policy for every form): a format error of a value that is there shows when the field is left, then follows the value; nothing is reported while the person types the first time; an empty required field shows on submit; on submit every field is checked, nothing is sent while one is invalid and focus goes to the first invalid control; a server error that belongs to a field (`409 source_key_taken`, a `400` whose issue path is `/key` or `/name`) is shown on that field, focuses it and goes away when the field is edited; any other failure is the `Notice` (`role="alert"`) at the top of the form. The submit button is disabled only while a request is in flight. The messages are fixed sentences in `src/messages.ts` (what is wrong, how to fix it, no code, never the server's text); the forms are `noValidate`.
- **Connect PostgreSQL:** Key (required, hint), Name (required), Connection URL (required, `PasswordInput`, `autoComplete="off"`, `noun` "password"), Schema (optional, hint "Defaults to public"), the currency select. After a failed submit the URL is emptied and reports nothing until the next submit; it is in the DOM only as the value of its input.
- **Token form** (Settings, Access tokens): "Token name" (required), "Role" and "Expires" (selects); "Create token" is never disabled by input.
- **Sign-in:** "Access token" is a `PasswordInput` (`autoComplete="off"`, `noun` "token"); its button stays disabled while the field is empty.

## The swap in group 5

Screens import only from `src/ui/` (`Screen`, `Button`, `LinkButton`, `Menu`, `MenuItem`, `MenuDivider`, `TextInput`, `PasswordInput`, `TextArea`, `SelectInput`, `FileInput`, `Switch`, `Checkbox`,
`Notice`, `Badge`, `Skeleton`, `Table`, `Dialog`, `ConfirmDelete`) and never style anything themselves. The
design-system components replace `src/ui/*` in a later change (part 2 of `swap-frontend-to-design-system`); the screens and the
tests that find things by role and name do not change.

## Tests

`pnpm --filter @paneloom/frontend test` runs in jsdom with an injected `fetch` (`App({ fetch, storage, now })`),
no server or network. `test/helpers.tsx` has the fake API; it fails any request outside `/api/v1/`.

A source can have a currency (an ISO 4217 code such as USD, set by an admin in Sources: on the add form, and per source with a select that saves at once; other roles see it as text). The
select lists "None", the common codes (USD, EUR, GBP, UAH, PLN, JPY, CHF, CAD, AUD), then every other code the browser knows, each as `<code> · <name>`. Money values (a KPI card
`format` or a chart `yFormat` of `currency`, a table column of type `currency`) go by precedence: the widget's `unit` (`<unit> <number>`, as before), else the source's currency
through `Intl.NumberFormat`, else the plain number. The digits of a currency value go by the widget: a KPI card shows the fraction digits only when the value is under
1,000 ("€12.50", "€1,344,500"; a big amount is rounded, not shown with cents, and `decimals` still sets exactly that many), a bar chart has one format for all its labels (and its "Show all" table
for its column): the largest absolute value decides, 1,000 or more gives no label any digits, otherwise all have the currency's digits, a table currency column has one format for the whole column (the
currency's digits for every value when any value of it has a fraction, otherwise none), and the value axis of a line chart drops the digits once its values reach 1,000. A KPI value
that was rounded (today only a currency value from 1,000 up) has a tooltip with its exact value ("€1,344,500.00", reachable with the keyboard), and the Query tab's Result row gives it too ("1 row · €1,344,500.00"; one row
reads "1 row"). The currency comes with each run result.
A category with no value reads "(No <field>)" ("(No owner)", "(No value)" when there is no name) in the subtle text colour in a bar row and a table cell, in the x label of a
line chart and in a filter option; the field is a table column's label, a chart dimension's alias, or the filter's label. After "Change" on a row that points at a field,
that field shows the focus ring even though a mouse click came before (`data-focus-ring`, removed on blur).
