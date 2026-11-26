The implementation starts only after the owner approves this change and the lead says so. The dependency order:

- 2 (API delta) and 3 (design system) can start together.
- 3 → 4.
- 2 → 4.2, 4.3, 4.4 and 4.5.
- 4 → 5.

Group 3 is one pull request that the designer reviews (owner decision a). Each other group is one pull request of about 1 500 lines or fewer, one commit per task group, with no AI attribution and no real credential. A separate tester agent writes the black-box tests of group 5 from these specs after the features merge; a bug it finds is an `it.fails("BUG: ...")` test. Items marked **WAITING** need the designer's answer and are not started until it arrives.

## 1. Spec

- [x] 1.1 This change: proposal, design with the API check and the open questions, tasks, deltas

## 2. Read-only API delta (backend, about 400 lines)

- [x] 2.1 `api/jobs.ts` and `api/alerts.ts`: the alert view gains `failedChecks` (the stored `failures`), `dashboardTitle` and `widget { title, component, display }`. These are read in the list statement (a join to the dashboard's current version and its source's `currency`), not per row, and run nothing against a source
- [x] 2.2 `api/reports.ts`: the report view gains `dashboardTitle`, `cards` and `lastRun` (the newest `scheduled` run; `cards` from `outcome.ok`, `no_data` and `unavailable`; `skipReason` from `outcome.reason`).
- [x] 2.3 `api/webhooks.ts`: `usedBy { alerts, reports }` counted through `visibleJobs(actor)` (design decision 2), and `jobs [{ id, kind, name }]` in `409 webhook_in_use`
- [x] 2.4 `api/sources.ts`: thread the request's actor into `settingsBody` from both `GET` and `PUT /settings` (neither passes one today), and add `jobs { email { available, allowedDomains }, webhooks { available, allowedHosts }, minPeriodMinutes }` for `editor` and `admin` only; nothing secret; `jobs` in a `PUT` body stays `400` (unknown key)
- [x] 2.5 The `disabledReason` values and the reset fields of the MODIFIED requirement: no code change (the code already does it), only `openapi.ts` and `docs/api.md` text; `openapi.ts` summaries, `docs/api.md` (the new fields and the `usedBy` rule), `CHANGELOG.md`
- [x] 2.6 The implementer's small tests: `usedBy` (list and `/{id}`) for an editor without a grant, an editor with a `view` grant, and an admin; `jobs` absent for a viewer token, `400` for `jobs` in a `PUT`; no source statement on a list. Then `pnpm check` through `heavy.sh`

## 3. Design-system components (about 1 500 lines; the designer reviews)

- [x] 3.1 Icons `BellIcon`, `MailIcon`, `WebhookIcon`, `PlayIcon`, `SendIcon`, `PauseIcon` (Lucide, the existing wrapper)
- [x] 3.2 `JobState`, `AlertBell`, `Disclosure`, `DayToggle` and `DayPicker`
- [x] 3.3 `RecipientChip` and `RecipientsField`: the keyboard rules, merging duplicates, the three messages, the `invalid` chip
- [x] 3.4 `AlertItem`, `AlertsPanel` (`list`, `empty`, `form-new`, `form-edit` as slots and props: no fetch, no router)
- [x] 3.5 `AlertRow`, `ReportRow`, `WebhookRow` with their header variants, as table rows with a stretched link and a ⋯ slot
- [x] 3.6 `Dialog` types `report` (480, a scrolling body), `webhook` (440) and `webhook-secret` (no Close, no Esc, Done only); `EmptyState` `page=alerts`
- [x] 3.7 A story in both themes for every variant and state; unit tests (the state word in every variant, the last day stays, the chip keys, `aria-expanded`, the secret dialog not closing on Esc); `docs/design-system.md` entries; `pnpm check` and `pnpm --filter @paneloom/storybook a11y` through `heavy.sh` with `A11Y_BROWSER`

## 4. Frontend screens (about 1 500 lines per item group)

- [x] 4.1 Routes `#/alerts`, `#/alerts/reports`, `#/settings/webhooks`, `#/dashboards/<id>/alerts/<widgetId>` and `#/dashboards/<id>/alerts/<widgetId>/<alertId>` (an unknown, foreign or hidden alert id opens the widget's list); the Alerts `NavItem` for editors and admins; not-found for a viewer
- [x] 4.2 `api.ts` types and calls for `/alerts`, `/reports`, `/webhooks` and `jobs` of `/settings`; `job-texts.ts` with the drawn texts, the operator words and signs, the schedule in words, and the field-path mapping
- [x] 4.3 The dashboard: the AlertBell state from `GET /alerts?dashboardId=`; the inspector's Alerts tab (`InspectorTab` `alerts`) with the list, the empty view, the new and edit forms, Run now and Send test after save, the threshold on the line chart while the form is open, and errors under their fields
- [x] 4.4 The Alerts page and the Reports page with sorting, the rows, `EmptyState` `page=alerts`, and the report dialog (new and edit; Preview email on a click)
- [x] 4.5 Settings · Webhooks: the list for editors and admins; for admins Add webhook, the secret dialog, Rename, Change URL, Rotate secret, Send test and Delete with the `webhook_in_use` refusal
- [x] 4.6 Focus, keyboard and live regions as design decision 9 says; the narrow layouts of decision 10
- [x] 4.7 `pnpm check`, then the tester browser suites with `A11Y_BROWSER` through `heavy.sh` (they skip silently without it)

## 5. Tests (tester agent, from the specs)

- [x] 5.1 API: the new fields of `jobs-api` and `sources-api`, the `usedBy` visibility rule against hidden dashboards, and that the unknown-id `404` and `403 forbidden` are unchanged
- [x] 5.2 Components: the scenarios of `alert-components`, in both themes, with axe
- [x] 5.3 Screens: the scenarios of `alerts-screens`, `app-navigation`, `widget-inspector` and `settings-screen`, with a viewer, an editor without a grant on a restricted dashboard, and an admin

## 6. WAITING for the designer

- [x] 6.1 **WAITING**: the texts of `disabledReason` (`manual`, `creator_token_revoked`, `access_lost`, `invalid_schedule`); until then, the interim table of design decision 6, not shipped
- [x] 6.2 **WAITING**: the texts of the 17 error classes (`lastErrorClass`)
- [x] 6.3 **WAITING**: run history: in scope or not, and where; with it, `skipReason` and `folded` on every run of `GET /alerts/{id}/runs` and `GET /reports/{id}/runs` (moved out of this change's API delta)
- [x] 6.4 **WAITING**: the Run now texts for not met, no data and error; how Send test shows its per-channel results; where a row's Run now or Send test shows its result
- [x] 6.5 **WAITING**: the delete confirmations (alert, report, destination), the Rename dialog, the title of the secret dialog after Rotate secret, the `webhook_blocked` reason texts and "webhooks off on this server"
- [x] 6.6 **WAITING**: the body line of the empty Reports tab; the Alerts tab when there are reports but no alerts
- [x] 6.7 **WAITING**: the narrow layouts (design decision 10 is a proposal) (Ticked at archive: closed by #529 (not planned: the designer checks narrow widths in the built app and opens one issue per problem).)
- [x] 6.8 **WAITING**: the count badge on the Alerts nav item
- [x] 6.9 **WAITING**: the dashboard ⋯ menu item "Email report…" and its screen. The report dialog's "Dashboard prefilled" mode is built with it. Until then, the `EmptyState` sentence that points at it is a question to the designer (design, open question 12) (Ticked at archive: built by `report-dialog-prefilled` (#675, #678, tester #677).)
