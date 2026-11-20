## 1. Spec

- [x] 1.1 This change (proposal, tasks, deltas), approved by the owner

## 2. Relative time (frontend)

- [x] 2.1 `relativeTime` in `packages/frontend/src/messages.ts`: the rules of "Relative time" (local time zone, calendar days, "Yesterday", "N days ago", "Nov 12" and the year when it is not this year, the future reads "now"); every caller keeps its `title` with the full date
- [x] 2.2 Update the existing tests that pin it: `history.test.tsx:79,92` (fix the zone and the time of day of `now`), `sources.test.tsx:64-66`, `dashboard-header.test.tsx:30`; new unit tests for each scenario of the requirement (minutes, hours, across midnight, days, dates, the year, the future)

## 3. Empty states (frontend)

- [x] 3.1 Dashboards, viewer: "No dashboards yet" / "Dashboards your team creates will appear here.", no button (`Dashboards.tsx`)
- [x] 3.2 Sources, a person who is not an admin: "No sources yet" / "Ask an admin to connect a database or upload a CSV file.", no button (`Sources.tsx`)
- [x] 3.3 Update `dashboards.test.tsx:155`, `sources.test.tsx:34-35`, `paneloom-logo.test.tsx:234-236` (done); `packages/backend/test/tester-app-shell-pages.integration.test.ts:444-447` (tester file: left to the tester)
- [x] 3.4 First run shows only the animated P: no `database` tile on the empty Sources page. **Design-system request (hers): `EmptyState` with an optional `icon`** (no tile when absent); until it is merged the frontend cannot drop the tile. Update `sources.test.tsx:27` (no `.pl-empty__tile`, one `#paneloom-p`); the Dashboards empty page keeps its tile

## 4. Add source menu (WAITS)

- [x] 4.1 **WAITS for her menu-button-icons code pull request** (`MenuItem.leadingIcon`, `Button.trailingIcon`) and, for the chevron on a menu trigger, her answer on a `Menu` pass-through or a `Button` as the trigger
- [x] 4.2 **WAITS for `mysql-adapter` task 3.5** (the Type control, the MySQL form). Then: the "Add source" button with the plus before and the chevron after; the items "CSV file" (`file-text`), "PostgreSQL" (`database`), "MySQL or MariaDB" (`database`), each with its leading icon; the Connect dialog opens with the chosen type and keeps the "Type" `SegmentedControl`
- [x] 4.3 Update the tests that choose an item: `sources.test.tsx:96-97,102,627-631`, `currency.test.tsx:176,193`, `primary-buttons.test.tsx:21,27`, `tester-app-shell-pages.integration.test.ts:382-383,409`, `tester-dashboard-count.integration.test.ts:116`, `tester-dialogs-ui.integration.test.ts:80-90`; new tests for the icons, the order, and the dialog opening on the chosen type

## 5. Ask AI panel (design-system request, hers)

- [x] 5.1 **Design-system request to the designer:** `packages/design-system/src/Chat.tsx` message text `pl-t-body` (13/20) and steps `pl-t-label` (12/16); `styles/chat.css` log padding `var(--space-4)`, summary row `padding: 6px 10px`; the action word stays `text-muted`. Her pull request, or the owner's go-ahead for ours, reviewed by her
- [x] 5.2 Rule checks in `packages/design-system/test/chat.test.tsx` (as `:178`); run the layout suite (`packages/storybook/layout`) and the a11y suite

## 6. FileDrop accessibility (design-system request, hers)

- [x] 6.1 **Design-system request to the designer:** the error line of a `FileDrop` field has `role="alert"` (`FormField` for that control, `form-components`); `FileDrop.tsx` stops copying the error into the status region (remove the effect that reads the description line); the status region keeps "ready to upload", "Uploading" and "Upload cancelled"; no `aria-errormessage`
- [x] 6.2 Tests: `packages/design-system/test/form.test.tsx:562-578`, `:536-547`; `packages/frontend/test/sources.test.tsx:793` (one alert, the zone line); the other FormField error lines stay without a role (`form.test.tsx:139-140`); story `FileDrop.stories.tsx`

## 7. Found in the build

- [x] 7.1 **Design-system request (hers):** `WidgetShell.tsx` always draws Show query icon-only (remove `iconOnlyQuery`); update `widget-shell.test.tsx:131-137`, `kpi-card.test.tsx:394`, `WidgetShell.stories.tsx:86-102`
- [x] 7.2 Choices rows in one list with the look of `.history__list` (`surface-sunken`, `radius-control`, divider) in `packages/frontend/src/canvas/canvas.css` and `query-tab.tsx`; a CSS test as `history.test.tsx:233-237`
- [x] 7.3 **Design-system request (hers):** `CopyButton` gets `variant` `"secondary" | "ghost"`; `query-tab.tsx:140` passes `variant="ghost"` with `size="sm"`; "Copy for AI" stays secondary; tests `inspector.test.tsx` (design-system) and `query-tab.test.tsx`; story `CopyButton.stories.tsx`

## 8. Waiting for her

- [ ] 8.1 **WAITS for her Version history Dialog `list` and `VersionRow` pull request** (her own OpenSpec change): switch the body of the dialog of the "Version history" item (`dashboard-header.tsx:217`) to them; the item itself already exists

## 9. Closing

- [x] 9.1 The tester's suites pass: `pnpm check`, `pnpm test:integration`, the browser suites with `A11Y_BROWSER` (they skip silently without it) including the `tester-*` files named in the proposal, the a11y and the layout checks, light and dark, at 1440, 1024, 640 and 320 px; no orphan `cli.js serve` left
- [x] 9.2 `docs/ui.md`, `docs/design-system.md` (for the requests), `CHANGELOG.md`
- [x] 9.3 Send the open questions of the proposal to the designer in one batch
