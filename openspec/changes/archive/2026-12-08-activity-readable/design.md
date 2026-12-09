## Context

Issue #910 (https://github.com/sotream/paneloom/issues/910) by the designer, about the build of 7 Dec; Figma `PTD-Components` node 662-26550 (its Event column is the old, wide one; "Copy SQL" in the corner of the code block stays as in the build, and Figma will follow). The tab is specified in `activity-log`; its widths in `page-table-widths`; the block and the tab line in `app-navigation`. The code is `ActivityRow.tsx` and `activity.css` in the design system and `screens/Activity.tsx`.

## Decisions

### Her decisions (issue #910, "Decision / Why / Rejected")

- **Decision:** Event is 400 px, not a fill column. It replaces the rule of 5 Dec (#854, #855). **Why:** real events are short, and the fill left about 650 px of nothing between the event and who did it. **Rejected:** the fill column; sizing to content, which would change the table's width when older events load. Source: #910.
- **Decision:** "Server token" wherever a person sees this name, version history too. Mapping it on display is fine, the stored label can stay. **Why:** the same actor shouldn't have two names. **Rejected:** Activity only. Source: #910 (her first answer was "Server token", with the Why "it is set in the server's configuration; \"static\" says nothing to the person reading the log", Rejected "static token"; the scope widened in her answer of 7 Dec).

### Other items of the issue taken as specified (no Decision block; Rejected: none stated)

- Items 1 to 6 of "The table" (the block as wide as the table; no fill on header and day rows, bordered tables keep theirs; cells start on the name's line; `body-strong`; the tab line starts where the table does, check the other tabs; the chevron as in `Disclosure`) and items 8 to 13 of "The details" (numbered parameters; Copy SQL with values; click anywhere on the row; the details continue the row; content on the text line of the Event column and no "SQL" label; tooltips), as the delta specs state them.

### Engineering decisions

- **"static token" is mapped on display**, not by changing the stored label or `STATIC_ACTOR.label`: in Activity by `actor.kind`, and in the other places a person sees the name (Version history, chat author, "Set by …") by the stored label "static token", since those answers carry no kind (the designer's answer, below). Why: older entries already hold "static token" and the API stays unchanged. Rejected: a migration of stored labels; changing `STATIC_ACTOR`.
- **`copySql` comes from the server** with the rule and function of `copy-for-ai` ("SQL for reading"; `sqlForReading` in `copy.ts`), on `GET /runs`, instead of a second implementation in the browser. Why: one set of literal rules (quotes, dates, lists, the dialect, the schema qualifier) for both copies. Cost: an additive field computed on read; the entry's `sql` and `params` are unchanged. This is an API change: OpenAPI and `docs/api.md` change, nothing is stored.
- **Event line 2 wraps** (the old spec cut it at one line with an ellipsis). Her item 1 says longer text wraps, and `page-table-widths` forbids an ellipsis on a page table.
- **The row click** is a handler on the `tr` that ignores a click that ends a text selection (`getSelection().toString()` not empty) and a click on the chevron button (which toggles by itself), so one click never toggles twice. The row stays without a `role`; the chevron is the one control for keyboard and assistive technology.
- **The chevron** is the right chevron, rotated to point down when open, as `Disclosure`; the old build used a down chevron rotated to point up.
- **The line under the tabs** takes its left edge from the same offset as the row dividers (the 12 px bleed of "All text sits on one line"), so one number serves rows and tab line; bordered tables are not bled.
- **Dates:** the day headings and the parameter values are not changed here. The open change `one-date-format` rewrites the heading "Nov 25" to "25 Nov". A parameter such as `2026-02-01` is a value sent to the database, shown as stored.

## Designer answers (7 Dec)

- Event line 2 wraps (yes).
- "Server token" everywhere, as in the decision above.

## Open questions

- The header fill of Alerts, Reports and Webhooks is already absent in the design-system CSS; the code check in task 2.3 decides whether any change is needed there.
- A deleted source: `copySql` uses the default dialect and no schema qualifier when the entry's source no longer exists. Acceptable?
