## Why

The designer answered the questions of 18 Nov (`app-shell` task 9.3, `design.md` "Decided and still open") and reviewed the build at 24096f5. This change records her answers, turns the ones that change behaviour into spec, and lists what waits for her own pull requests. Spec only: nothing is implemented until the owner approves it.

Merged changes and living specs are not edited. Where a statement lives only in a change that is merged but not yet archived (`app-shell`, `app-shell-corrections-2`, `mysql-adapter`), the delta modifies it by name, as `app-shell-corrections-2` did.

## Decided, no change (recorded here, no delta)

- The 1200 px page stays centred (`app-shell` design, open question 1; `Screen` in `packages/frontend/src/ui`).
- Ideas stay in the Ask AI panel until she draws the empty canvas (open question 6).
- The `MySQL` tile uses the `database` icon with its label: already in `menu-button-icons` (`SOURCE_TYPES.mysql`); reference only.
- Currency dialog: the field label "Show money values in" and the hint "Formatting only, nothing is converted. You can change it later." are already the code (`packages/frontend/src/messages.ts` `CURRENCY_FIELD`, `CURRENCY_HELP`; `packages/frontend/src/screens/Sources.tsx:110`) and the spec (`openspec/specs/sources-screen/spec.md` "An admin sets a source's currency"; `openspec/changes/app-shell/specs/sources-screen/spec.md`). Nothing to change; her answer confirms them.
- The SQL of the Query tab already collapses to 5 lines with "Show full query · N lines" and "Show less": `openspec/specs/sql-display/spec.md` "Display SQL in the run result and the Query tab", `openspec/specs/widget-inspector/spec.md` "Query tab", code `COLLAPSED = 5` in `packages/frontend/src/canvas/query-tab.tsx:33,273-285`. The decision of 8 Nov is in `openspec/changes/archive/2026-11-12-polish-widget-inspector/`. No change; only "Copy SQL" changes (below).
- `accent-wash` on a selected card (the code is right), the tile icon in `icon-muted` (the code is right), the account button at 28 px, "9.5 vs 10 px stays" in the Ask AI panel.
- The Login page is not drawn: not touched. Raw names (decision F) are known and out of scope.
- The Version history dialog (`list` Dialog, `VersionRow`) is her own design-system pull request through OpenSpec, not ours. The "Version history" item of the dashboard "⋯" menu already exists (`packages/frontend/src/screens/dashboard-header.tsx:138`, spec `app-navigation` "Dashboard page header") with a plain dialog (`VersionHistory`, line 217); switching its body to her `list` Dialog and `VersionRow` WAITS for her pull request (a task below, no delta: her change owns the component's spec).

## What changes

### Shell (`app-shell` 9.3 follow-ups)

1. **Add source is a menu of three typed items.** Today `packages/frontend/src/screens/Sources.tsx:171-174` has the button "Add source" (plus icon) with the items "Upload CSV" and "Connect PostgreSQL". Now: the button has the `plus` icon before and `chevron-down` after the label; the menu has "CSV file" (`file-text`), "PostgreSQL" (`database`) and "MySQL or MariaDB" (`database`), each with a leading icon in `icon-muted`. The Connect dialog opens with the chosen type and keeps a "Type" `SegmentedControl` so the type can be changed inside it. Dialog titles stay "Upload CSV", "Connect PostgreSQL", "Connect MySQL or MariaDB". Spec: `source-screens` "Add source" (of `app-shell`) and "The Connect dialog offers a database type" (of `mysql-adapter`). Her answer is the confirmation that `mysql-adapter` task 3.5 waited for ("the designer confirms the control (or a second button)"): the control stays, plus the menu.
2. **Empty-state texts for roles without rights.** `packages/frontend/src/screens/Dashboards.tsx:131-138` and `Sources.tsx:205-207`: Dashboards, viewer: "No dashboards yet" / "Dashboards your team creates will appear here.", no button (today the line is "Ask an editor to create one."). Sources, a person who is not an admin (editor or viewer): "No sources yet" / "Ask an admin to connect a database or upload a CSV file.", no button (today "No data source yet" / "Ask an admin to connect one."). Spec: `app-navigation` "Empty pages" (of `app-shell`), `source-screens` "The empty Sources page" (of `app-shell`).
3. **First run is the animated P only.** On the empty Sources page the animated P replaces the `database` tile of the `EmptyState`; the two are not shown together (today `Sources.tsx:187-208` draws `PaneloomLogo` and an `EmptyState` with the tile). Spec: `source-screens` "The empty Sources page" and "First-run logo" (living). The Dashboards empty page keeps its `layout-grid` tile.
4. **Relative time, hybrid.** Today `relativeTime` (`packages/frontend/src/messages.ts:199-208`) gives "now", "N min ago", "N h ago", "N d ago". Now: under 1 min "now" (unchanged), under 1 h "N min ago", the same day "N h ago", the day before "Yesterday", 2 to 7 days "N days ago", older a date "Nov 12" (the year added when it is not this year). Used by the dashboard cards and header, the source cards, the History rows and the version dialog (`Dashboards.tsx:104`, `dashboard-header.tsx:121,226`, `Sources.tsx:156`, `canvas/history.tsx:172`). Spec: new requirement "Relative time" in `app-navigation`; "A source card" (of `app-shell-corrections-2`) gets the reference and the "3 days ago" example.

### Ask AI panel

5. Message text in `body` (13/20; today `pl-t-data`, 12/16, `packages/design-system/src/Chat.tsx:72`), steps in `label` (12/16; today `pl-t-caption`, 11/14, `Chat.tsx:82`), log padding 16 on all sides (today `space-3 space-4`, `packages/design-system/src/styles/chat.css:23`), summary row padding 6 px / 10 px (today `space-1 space-2`, `chat.css:43`); the action word keeps `text-muted` (`chat.css:46`). Token values are those of `packages/catalog/tokens/export/typography.json` (body 13px, line-height 1.5385 = 20; label 12px, 1.3333 = 16). Spec: `chat-panel` "The conversation". The files are in the design system, so this is a design-system request (see "Waiting and her-owned").

### FileDrop accessibility (design system)

6. Today the error text is in two places: the `FormField` line (`aria-describedby`, no role, `openspec/specs/form-components/spec.md` "FormField") and the `role="status"` live region that `FileDrop` fills with the same text (`packages/design-system/src/FileDrop.tsx`, the effect "the error text is the description line"), which made `sources.test.tsx` flaky with two matching elements (#356, e12ea3a). Now the error text is in one element, the line under the field, read through `aria-describedby`, with `role="alert"`; the status region carries only the state changes ("<name>, <size>, ready to upload.", "Uploading <name>.", "Upload cancelled."). Spec: `form-components` "FormField" (the one exception to "no role=alert" for a `FileDrop` field) and "FileDrop". This is a design-system request.

### Found in the build

7. **Widget header "Show query" is icon-only at every width** with the tooltip (`WidgetShell.tsx:103,153` shows the label from 5 columns up and truncates titles on 6 columns). Spec: `widget-shell` "Header". `ShowQuery` with a label stays for the widget body next to Retry and Cancel (`controls` "ShowQuery", unchanged).
8. **Inspector Choices** rows: one list on `surface-sunken` with `radius-control`, like History of the Edit tab (`canvas.css:22-24`); today a plain `ul` (`canvas.css:61-62`). Spec: `widget-inspector` "The Query tab lists Choices".
9. **Copy SQL** is ghost size `s` with the `copy` icon and no border; "Copy for AI" stays secondary. `CopyButton` has no variant today (`packages/design-system/src/CopyButton.tsx`, always `secondary`), so it gets `variant`. Spec: `widget-inspector` "Copy button" and "Query tab".

## Waiting and her-owned

- **WAITS for her menu-button-icons code pull request** (`openspec/changes/menu-button-icons`: `MenuItem.leadingIcon`, `Button.trailingIcon`): item 1 (icons in the menu, the chevron on the button). The `Menu` trigger "button" draws no chevron (`menu-button-icons/design.md` decision 4): the trailing icon on the Add source trigger needs either a `Button` as the trigger or a `Menu` pass-through, a design-system request to her.
- **WAITS for `mysql-adapter` task 3.5** (the Connect dialog's Type control and the MySQL form): the "MySQL or MariaDB" item and the control are built there; this change only fixes how they are opened.
- **Her-owned design-system changes (requests, not ours to merge unasked):** `chat.css` and `Chat.tsx` (item 5), `FileDrop.tsx` and `FormField.tsx` (item 6), `WidgetShell.tsx` (item 7), `CopyButton.tsx` `variant` (item 9), `EmptyState` with an optional `icon` (item 3). Per the owner's rule the design system is hers (Figma `W4Mo7g2KGL29K7iuzp0V5u`, read-only); each such task is marked and is sent to her as a request or a pull request she makes herself, and our frontend tasks follow when it is merged.
- **WAITS for her Version history Dialog `list` and `VersionRow`** (her OpenSpec change): the dashboard dialog body.

## Capabilities

### Modified Capabilities

- `chat-panel`: "The conversation".
- `source-screens`: "Add source" and "The empty Sources page" (of `app-shell`); "The Connect dialog offers a database type" (of `mysql-adapter`); "A source card" (of `app-shell-corrections-2`); "First-run logo" (living).
- `app-navigation`: "Empty pages" (of `app-shell`).
- `widget-shell`: "Header".
- `widget-inspector`: "Copy button", "Query tab", "The Query tab lists Choices".
- `form-components`: "FormField", "FileDrop".

### New Requirements

- `app-navigation`: "Relative time".

## Existing tests whose texts change

For the lead to warn the tester. Lines are on main at 675b56d. "Pass unchanged" lines are listed because they sit next to a changed one or are easy to doubt.

Empty states and first run
- `packages/frontend/test/dashboards.test.tsx:155` the viewer line "Ask an editor to create one." becomes "Dashboards your team creates will appear here." (the heading at :154 stays).
- `packages/frontend/test/sources.test.tsx:34-35` heading "No data source yet" becomes "No sources yet"; line "Ask an admin to connect one." becomes "Ask an admin to connect a database or upload a CSV file.".
- `packages/frontend/test/sources.test.tsx:27` `.pl-empty__tile svg` is expected for the admin first run: now there is no tile (the logo instead).
- `packages/frontend/test/paneloom-logo.test.tsx:234-236` finds "Ask an admin to connect one." to place the logo above it: the new line. `:162-163,173-174` unchanged (admin: heading "Add your data", the two first-run buttons "Connect PostgreSQL" and "Upload CSV" stay).
- `packages/backend/test/tester-app-shell-pages.integration.test.ts:444-447` (editor: "No data source yet", "Ask an admin to connect one."). `:435-441` (admin) unchanged.
- `packages/design-system/test/shell-components.test.tsx:155-158` is a component test with its own text; it changes only if `EmptyState`'s `icon` becomes optional and the test is extended.

Add source menu (item labels change, dialog titles do not)
- `packages/frontend/test/sources.test.tsx:96-97` the items `["Upload CSV", "Connect PostgreSQL"]` become `["CSV file", "PostgreSQL", "MySQL or MariaDB"]`; `:102`, `:627-631` (`openForm` picks the item by the dialog's name).
- `packages/frontend/test/currency.test.tsx:176,193`, `packages/frontend/test/primary-buttons.test.tsx:21,27` (menuitem names).
- `packages/backend/test/tester-app-shell-pages.integration.test.ts:382-383,409`, `packages/backend/test/tester-dashboard-count.integration.test.ts:116`, `packages/backend/test/tester-dialogs-ui.integration.test.ts:80-90` (`openAdd` clicks the menu item by the dialog's name; its callers at :114,139).
- `packages/frontend/test/access.test.tsx:101,131,143` ("Add source" button presence by role) unchanged.

Currency dialog: no test changes (`packages/frontend/test/currency.test.tsx:117-196`, `sources.test.tsx:196,233,1096`, `packages/backend/test/tester-review-fixes-ui.integration.test.ts:365,383`, `tester-app-shell-pages.integration.test.ts:368` already read "Show money values in").

Relative time
- `packages/frontend/test/history.test.tsx:79` (`relativeTime` of 0, 59 s, 6 min, 2 h, 3 d gives "now", "now", "6 min ago", "2 h ago", "3 d ago"; the last becomes "3 days ago", and "2 h ago" depends on the day of the fixed `now`, which is 10,000,000 ms after the epoch; the test must fix the zone and a time of day). `:92` ("AI · 6 min ago", "AI · 2 h ago": same day-dependence).
- `packages/frontend/test/sources.test.tsx:64-66` ("Connected 2 d ago", "Uploaded 1 d ago", "Connected 1 d ago": "2 days ago", and "Yesterday" for 1 day).
- `packages/frontend/test/dashboard-header.test.tsx:30` ("Updated 2 d ago": "2 days ago").
- `packages/frontend/test/dashboards.test.tsx:28` reads the time from the DOM (passes); `packages/design-system/test/shell-components.test.tsx:174,182,191` pass the string in (unaffected).

Show query
- `packages/design-system/test/widget-shell.test.tsx:131-137` ("at 4 columns or fewer Show query is icon-only, wider it has its text": now icon-only at 5 columns too).
- `packages/design-system/test/kpi-card.test.tsx:394` (`textContent` of the header buttons `["Show query"]` becomes `[""]`).
- `packages/design-system/test/controls.test.tsx:146-166` (`ShowQuery` with `label`) unchanged: the labelled form stays for the widget body.
- `packages/storybook/stories/WidgetShell.stories.tsx:86-102` (the story "At 4 columns or fewer, Show query is icon-only").
- Unchanged, by accessible name: `packages/frontend/test/canvas.test.tsx:329`, `inspector.test.tsx:20,31`, `packages/backend/test/tester-chat-nav-ui.integration.test.ts:464-474`, `packages/storybook/layout/run.ts:95`.

Copy SQL
- `packages/design-system/test/inspector.test.tsx:142-225` (`CopyButton`: the default stays secondary; a test is added for `variant="ghost"`). `packages/frontend/test/query-tab.test.tsx:55-62` (name `/Copy SQL/`) and `packages/backend/test/tester-export-ui.integration.test.ts:362-363` (Tab from Copy SQL reaches Download CSV) pass unchanged; add the check that Copy SQL has `pl-button--ghost`. `packages/storybook/stories/CopyButton.stories.tsx:14`.

Choices
- No test pins the Choices list style. Add one in the style of `packages/frontend/test/history.test.tsx:233-237`.

FileDrop error and live region
- `packages/design-system/test/form.test.tsx:562-578` ("announces a selected file, the start of the upload, a cancel and the error": the error text leaves the status region, `:575-577`); `:536-547` (error state: add `role="alert"` on the line); `:413,432-433` (the status region stays, empty at first); `:139-140` (FormField error line has no role: stays true for other controls).
- `packages/frontend/test/sources.test.tsx:793` (`queryByRole("alert")` is null while the zone line shows a client-side error: now exactly one alert, the zone line); `:758` and `:339,439,595` unchanged; `:644` (`zoneLine` helper) and `:733-741,791,840` (read the line by id) pass unchanged.
- `packages/frontend/test/replace-file.test.tsx:144-156` (`findAllByText`, passes) and `:296` (the Notice status "Replacing the file.", unaffected).
- `packages/backend/test/tester-replace-csv-ui.integration.test.ts:247` (`.first()`, passes).
- `packages/storybook/stories/FileDrop.stories.tsx` and the a11y suite (`packages/storybook/a11y/run.ts`) run it.

Ask AI sizes
- No test pins the size classes or the padding of the log, steps or summary (checked: `packages/design-system/test/chat.test.tsx:121-124,172-195`, `packages/frontend/test/chat.test.tsx:471`, `packages/design-system/test/motion.test.ts:104` read class names and other rules). Selectors `.pl-msg`, `.pl-summary__row`, `.pl-summary__title`, `.pl-msgbox__*` must stay. Add rule checks in the style of `chat.test.tsx:178`. The layout suite (`packages/storybook/layout`) measures the panel: run it.

## Open questions

1. Relative time: "up to a week" is read as 2 to 7 calendar days ("7 days ago"), the date from 8 days; the year is added to the date when it is not the current year ("Nov 12, 2025"); under 1 minute stays "now". She named none of these.
2. Summary row "6/10": read as padding 6 px above and below, 10 px at the sides. Its text style (today `caption`, 11/14) is not named; kept. Her confirmation needed on both.
3. Type control name: she says "Type"; `mysql-adapter` said "Database type". The delta uses "Type" (its tests are not written yet).
4. FileDrop: she names the status states "uploading, done"; there is no "done" state in `FileDrop` (a finished upload closes the dialog). The delta keeps the three existing announcements (ready, uploading, cancelled).
5. Dashboards empty page for an editor with no sources shows "Add your data" and a button to Sources, which an editor cannot use (only an admin adds sources). Not in her answers; unchanged.
6. First-run buttons stay "Upload CSV" and "Connect PostgreSQL" (`app-shell`) or "Connect database" (`mysql-adapter` "The sources list names the type"): the two merged texts disagree and her answer does not decide it.
7. The tooltip of the icon-only Show query reads like its name ("Show query of Leads per week"), as every `IconButton` tooltip does (`tooltip` spec). Say if she wants only "Show query".
8. The empty-state for a role without rights: "Sources, editor who cannot add" is applied to every person who is not an admin (a viewer too).

## Impact

Spec and tasks only. When implemented: `packages/frontend` (`Sources.tsx`, `Dashboards.tsx`, `messages.ts`, `canvas/query-tab.tsx`, `canvas/canvas.css`, `canvas/history.tsx`), and design-system requests for `chat.css`, `Chat.tsx`, `FileDrop.tsx`, `FormField.tsx`, `WidgetShell.tsx`, `CopyButton.tsx`, `EmptyState.tsx`; docs `docs/ui.md`, `docs/design-system.md`, `CHANGELOG.md`. No API, store, model or prompt change; no migration.
