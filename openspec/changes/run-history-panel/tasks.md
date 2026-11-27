Spec first. The code follows after `list-page-layout` is merged, one commit per task, with no AI attribution. The backend group comes first and is its own pull request.

## 1. Spec

- [ ] 1.1 This change: proposal, design, tasks, deltas (spec only)

## 1b. Backend (read-only fields, owner decision 27 Nov)

- [x] 1b.1 Migration (next free number): nullable `deliveries.http_status integer CHECK (http_status BETWEEN 100 AND 599)`, additive; the fixture of the store before it, its README paragraph and `upgrade-<N-1>.integration.test.ts` by the newest-1 rule of `internal-store`
- [x] 1b.2 `jobs/deliver.ts`: keep the receiver's status from the webhook sender's result and store it in the `UPDATE deliveries` that stores the outcome; `null` for email and for attempts with no answer. Unit tests: 502 three times → `httpStatus` 502; a timeout → `null`
- [x] 1b.3 `api/jobs.ts` (runs lists): `httpStatus` on each delivery; `api/reports.ts` (view): `misfireGraceMinutes` from the configuration; a body with `misfireGraceMinutes` is `400` at its path. Tests for each scenario of the two `jobs-api` requirements
- [x] 1b.4 `api/openapi.ts` summaries, `docs/api.md`; the test that compares OpenAPI with the routes passes

## 2. Components (design-system)

- [x] 2.1 `RunTag`, `RunRow`, `RunGroup` and `RunHistoryPanel` per `alert-components` "RunRow, RunTag and RunGroup"; exported from `index.ts`; stories in light and dark from the Figma screens (an alert's whole list, a report); tests for `aria-expanded` and axe

## 3. Frontend

- [x] 3.1 `api.ts`: read-only types of a run and a delivery with the field names of `jobs-api` (with `httpStatus`), `misfireGraceMinutes` on the report view; `listRuns(kind, id, offset)` with `limit=50`
- [x] 3.2 `job-texts.ts`: `RUNS_KEPT = 100` (with the comment and the repository test of design decision 4), the status/tag choice, the value line, the note line, the fold rule (design decision 3), the day headings in the viewer's zone, the details lines (reusing `channelStatus`, `ERROR_CLASSES`, `sendsToWords`); `channelStatus` handles `dropped` and `pending`. Unit tests for every scenario of "A run row", "Quiet checks fold" and "Run details"
- [x] 3.3 `screens/Alerts.tsx`: "Run history" in both row menus between Send test and Pause/Resume; the panel (open, switch job, × and Escape, focus return, the row highlight, loading, failure with Try again, "Load older runs" with duplicate drop by `id`, the no-run text)
- [x] 3.4 `docs/ui.md` (Run history), `CHANGELOG.md`
- [x] 3.5 `pnpm check`, then the tester browser suites with `A11Y_BROWSER`; look for orphaned `cli.js serve` processes after the run

## 4. Tests (tester agent, from the specs only)

- [ ] 4.0 Black-box API tests for the scenarios of `jobs-api` "A delivery says what the receiver answered" (a local receiver answering 502, one never answering) and "The report view names the misfire grace" (default and `JOBS_MISFIRE_GRACE=90`), and the upgrade from the fixture
- [ ] 4.1 Black-box tests for every scenario of `run-history`, with runs written by the real scheduler and Run now on a test server (no billed model call), including a failed webhook to a local receiver
- [ ] 4.2 Browser: the panel 440 px with `shadow-popover`, focus and Escape, light and dark, axe with the panel open, full width at 375 px
- [ ] 4.3 Checks that opening the panel sends only `GET` requests and that no address, URL or SQL appears in the panel
- [ ] 4.4 A bug found is an `it.fails("BUG: ...")` test, reported back; no implementation code is changed by the tester
