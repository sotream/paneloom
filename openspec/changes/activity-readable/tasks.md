## 1. This change

- [ ] 1.1 Proposal, design, delta specs (spec only; owner approval before any code)

## 2. Implementation

Every brief: `pnpm -r typecheck`; a clean build (`pnpm -r build`) before any browser run; Node 26 PATH; look for orphaned `cli.js serve` processes after the run; no write path to a source; Figma is read-only, her text is the authority.

- [x] 2.1 Backend `GET /api/v1/runs`: `copySql` on entries with `sql`, from `sqlForReading` with the source's dialect and no schema qualifier; OpenAPI, `docs/api.md`; unit and integration tests (quote, dates, lists, no `sql`, a deleted source)
- [x] 2.2 Design system `ActivityRow`, `activity.css`: Event 400 px with wrapping line 2, `body-strong` name, top-aligned cells, no header and day fill, right/down chevron, row click, details continuing the row (fill, full width, no radius, line under), content on the text line of the Event column, no "SQL" label, code block full width, chevron tooltip, numbered parameters
- [x] 2.3 Design system: the same header rule on the jobs table (Alerts, Reports, Webhooks) and the bordered tables keep theirs; the tab line starts where the table does on every tab of Monitoring and Settings; the block width follows the table (no 1200 forcing for Activity)
- [x] 2.4 Frontend `Activity.tsx`: "Server token" by `actor.kind` and, in Version history, the chat author and the Choices badge, by the stored label "static token" (one helper), `$<n> = <value>` lines, "Copy SQL" copies `copySql`, no "SQL" label; stories and tests updated
- [x] 2.5 `docs/ui.md`, `docs/api.md`, `CHANGELOG.md`; `pnpm check`

## 3. Tests (tester agent, from the specs only)

Every brief: `pnpm -r typecheck`; a clean build before browser runs; run ALL backend `tester-*.integration.test.ts` files (not only a new one) and the frontend suites with `A11Y_BROWSER` set, which skip silently without it; look for orphaned `cli.js serve` processes.

- [ ] 3.1 API: `copySql` equals `sql` with the literals of `copy-for-ai`, `sql` unchanged, absent without `sql`, no secret or `actor.id` anywhere
- [ ] 3.2 Widths: Event 400 px, longer text wraps, no ellipsis; the block and the tab line as wide as the table at 1440 and 1920 px; the table does not change width when older events load
- [ ] 3.3 Fills: no fill on the header and day rows of Activity, Alerts, Reports, Webhooks; View data and Access tokens keep theirs; light and dark
- [ ] 3.4 Alignment: cells on the name's line with a wrapped second line; the name is `body-strong`; the tab line starts 12 px left of the text line on every tab (also General settings, Data & privacy, Access tokens, Webhooks, Alerts, Reports)
- [ ] 3.5 Details: row click toggles, a text selection does not, one click on the chevron toggles once, Enter on the chevron; tooltips "Show details" / "Hide details" with the accessible name unchanged; chevron right and down; the details' fill, width, radius and lines; content on the text line of the Event column; no "SQL" label; "$1 = month" lines; Copy SQL puts `copySql` on the clipboard
- [ ] 3.6 "Server token" for `static` entries, including old ones labelled "static token", and in Version history, the chat author and the Choices badge; 320 and 1280 px, a11y
