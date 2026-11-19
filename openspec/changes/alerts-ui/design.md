## Context

This design was written on `main` (ced10098) against the designer's Figma file `PTD-Components` of 19 November. The file was read only. The components frame is `466:9517`: icons, `JobState`, `RecipientChip`, `RecipientsField`, `DayToggle`, `DayPicker`, `Disclosure`, `AlertBell`, `AlertItem`, `AlertsPanel`, `AlertRow`, `ReportRow`, `WebhookRow`. The screens frame is `471:10331`: the dashboard with the inspector's Alerts tab in light and dark, Alerts in light and dark, Alerts empty, Reports, Reports with Edit report, Settings · Webhooks, Add webhook, and Webhook added. The `Dialog`, `EmptyState`, `AppNav`, `Inspector`, `WidgetHeader`, `LineChart` and `ChartThreshold` descriptions carry the 19 November additions. No screenshot of the file is committed.

What exists:

- Backend: `api/alerts.ts`, `api/reports.ts`, `api/jobs.ts`, `api/webhooks.ts`, the role table `auth/roles.ts` (`JOB_PERMISSIONS`: every job route needs `editor`; `GET /webhooks` and `GET /webhooks/{id}` need `editor`; the other webhook routes need `admin`), the scheduler `jobs/*.ts`, and `GET /settings` in `api/sources.ts`. There is no route named `config` or `capabilities`. `GET /settings` (role `viewer`) is the one response that describes the server's configuration (`model.provider`, `location`, `allowRemote`), so the delta extends it.
- Design system: `Button`, `IconButton`, `Menu`, `Tabs`, `Dialog` (types `confirm`, `danger`, `connect`, `upload`, `token`), `Notice`, `FormField`, `TextField`, `SegmentedControl`, `Switch`, `Tooltip`, `EmptyState`, `AppNav`, `NavItem`, `PageHeader`, `InspectorPanel`, `LineChart` (with a `threshold` prop that draws `ChartThreshold`), and icons including `PlusIcon`, `ChevronLeftIcon`, `ChevronRightIcon`, `ChevronDownIcon`, `CloseIcon`, `CircleAlertIcon`, `CheckIcon`. There is no checkbox component (the filters draw their own box), no `bell`, `mail`, `webhook`, `play`, `send` or `pause` icon, and no `ellipsis` or `copy` icon in `icons.tsx`. The menus use `Menu` and `CopyButton`, whose icons are inside those components.
- Frontend: the router (`#/dashboards/<id>`, `#/settings/<tab>` with `general`, `data-privacy`, `access-tokens`), the inspector (`InspectorTab = "query" | "edit"`), and the topbar with the design-system `AppNav`.

## API facts, verified against the code

Each fact of the hand-off was read in the code. "OK" means the code matches; the other rows are mismatches the UI must follow.

| Fact | Code | Verdict |
| --- | --- | --- |
| `schedule { everyMinutes }`, `JOBS_MIN_PERIOD` (default 5) to 1440 | `parseAlertSchedule(input, minPeriod)`; `config.ts` `int("JOBS_MIN_PERIOD", 1, 1440, 5)` | OK. Any integer in the range is accepted, not only the presets |
| `point` `last` or `previous` | `readSettings`; `readingNumber` takes row −1 or −2 | OK. Absent means `last` |
| `measure`, the alias of a measure, for `LineChart` only | `checkWidget`: a `KpiCard` with `measure` or `point` is `400` at its path | OK. Absent means the widget's first measure |
| `forChecks` 1 to 10 | `intIn(fv, 1, 10)` | OK, default 1 |
| `cooldownMinutes` 0 to 10080, default 60 | `intIn(cv, 0, 10080)`; POST base 60 | OK |
| `renotifyMinutes` 0 or 60 to 10080, and at least `cooldownMinutes` | `readSettings` | OK, default 0. The rule applies only when `renotifyMinutes` is above 0 |
| `onNoData` `error` or `ignore` | `readSettings` | OK, default `error` |
| The widget runs without dashboard filters | `createWidgetRunner` passes `[]` filters | OK |
| A reset on `widgetId`, `condition`, `measure` or `point` | `PATCH` `reset = ...` | OK. The living `jobs-api` text names only `widgetId` and `condition`; the `alerts` spec and the code also reset on `measure` and `point` |
| Paused means `enabled: false`, `disabledReason` `manual`, `creator_token_revoked` or `access_lost` | `runner.ts` also pauses with **`invalid_schedule`** | **Mismatch**: four reasons, not three. The living `jobs-api` lists `null`, `manual` and `creator_token_revoked` only |
| States `ok`, `triggered`, `error` (reports `ok`, `error`); `no_data` is a run status | `STATES`; alert fire status `ok` or `no_data`; report `ok`, `partial`, `error`, `skipped` | OK. A report run can also be `partial` |
| "since" is `stateSince` | `baseView` | OK |
| The error reason is `lastErrorClass` | `baseView`; `RunClass` in `jobs/run-widget.ts` has 17 words | OK. The list is in the error-class table below |
| Field errors: `400` `issues[{ path, message }]`, plus the `422`s with or without `path` | `invalid()` → `400 invalid_request { issues }`. `422 not_reportable` and `recipient_not_allowed` carry `path`. `not_alertable`, `channel_unavailable` (with `channel`) and `webhook_blocked` (with `reason`) carry none | OK |
| Report schedules daily, weekly (`weekdays` 1–7), monthly (`dayOfMonth` 1–28 or `"last"`), with a time zone | `parseReportSchedule`: `{ frequency, time "HH:MM", weekdays? , dayOfMonth? }`, and `timezone` as **a separate body key**, an IANA name | OK. The time zone is not inside `schedule` |
| At most 12 `KpiCard` `widgetIds` per report | `checkCards`: 1 to 12 distinct ids; `null` or absent means every KPI card | OK. "All KPI cards" is `widgetIds: null` |
| `POST /reports/{id}/run` returns `subject` and `text`, which is the preview | `{ status, items, subject, text, errorClass? }` | OK. It also **records a manual run**, takes a run slot and the source budget, and counts in the job-action window. That is why the preview runs on a click, not when the dialog opens |
| At most 3 `webhookIds` per alert | `readChannels`, for reports too | OK |
| `name` 1 to 80 | `readName` (with `SAFE_TEXT`); webhooks use `textField(…, 1, 80)` | OK |
| At least one channel | `readChannels`: `400` at `/recipients` | OK |
| `jobs_limit`, `webhooks_limit` 20, `webhook_name_taken` | all `409`; `JOBS_MAX` default 100 | OK |
| `429 RATE_LIMIT_JOB_ACTIONS` | the body is **`{ "error": "rate_limited" }`** with `retry-after`; `RATE_LIMIT_JOB_ACTIONS` is the variable | **Naming only**: the UI reads `rate_limited` and `retry-after` |
| `409 access_lost` on test | `refuseLostCreator`, on `…/test` only | OK. Run now does not refuse |
| Per-channel test results | `{ results: [{ channel, target, status: sent, failed or blocked, class }] }`; email `target` is `null` | OK. A recipient has no address in its result: the UI matches results to recipients by order |
| `warnings` `channel_unavailable` | `baseView` | OK |
| Alert run now | `{ status: ok, no_data or error, value, formatted, conditionMet, errorClass? }` | OK. `formatted` is the widget's format |
| A percent threshold | `formatReading`: "a percent is a fraction shown times 100"; the value read is a fraction | **A UI rule**: a percent typed as `3` is sent as `0.03`, and a stored `0.03` is shown as `3` |
| Webhook view | `{ id, name, host, port, urlSet, secretSet, secretRotatedAt, previousSecretUntil, createdAt, createdBy }` | OK for "Created Nov 3", "Rotated Nov 12" and "old secret valid until 14:20". `usedBy` is missing (delta) |
| Delete a destination in use | `409 webhook_in_use { jobIds }` | Ids only. The refusal in the mockup "lists the alerts and reports", which needs names (delta) |

## Figma against the API

These conflicts or gaps were found. Each has the decision this change takes; the ones that need the designer are in the open questions.

1. **The Checks column is the schedule**, not a streak. `AlertRow` "Checks" shows "Every 15 min". The count of failed checks is in the second line of Last value: "Source unreachable (3×)". The delta adds `failedChecks`, which is the stored `failures`, the failed fires in a row. The code also stores a `streak`, the successful checks in a row that go against the state. The hand-off called the failed-checks count "streak", but it is a different field. `streak` is not exposed, because no screen shows it.
2. **`disabledReason` has four values** (`invalid_schedule` too); the `jobs-api` MODIFIED delta of this change records the fourth. The drawn paused row names who paused it and when. That needs a stored pauser and time, which is a write path, so it is out of this change: a paused row shows "Paused" and the reason text.
3. **Cooldown default.** The mockup agrees with the API: the summary of a new form says "quiet for 1 h", and the edit form shows "1 hour". "Off" is only the first option of the list. The default stays 60 minutes, and the designer is asked to confirm (open question 4).
4. **"Every 15 min" and the presets.** The form offers 5, 15 or 30 minutes, 1 or 6 hours, or 1 day. The API accepts any integer from `JOBS_MIN_PERIOD` to 1440. Presets below `minPeriodMinutes` are left out. A stored value that is not a preset is shown as one more option, "<n> minutes", so editing does not change it silently.
5. **The Last value of a paused alert is "—"**, though the API keeps `lastValue`. This change follows the mockup.
6. **"All KPI cards" includes cards added later**, which is `widgetIds: null`. OK.
7. **"Dashboard · Widget", "Dashboard · N cards" and values formatted like the widget** need the dashboard and widget titles and the widget's format on list pages. Today the views carry only ids. The delta adds them. The alternative, fetching every dashboard document from the list page, would cost N calls.
8. **"3 of 3 cards", "11 of 12 cards", "Skipped: the service was down", "Failed today, 07:00"** need the last scheduled run of a report. The view has only `lastStatus` and `lastRunAt` (the time of the last check, not the slot). The counts are in `job_runs.outcome`, and the skip reason is in the outcome as `reason: "missed"`. Neither reaches a view today. The delta adds `lastRun` with its `skipReason` to the report view. The runs list stays unchanged and waits with run history.
9. **Webhook "Used by"** splits alerts and reports ("2 alerts, 1 report"), so `usedBy` is two counts, not one.
10. **The allowed hosts and domains** appear in the texts ("Only these hosts are allowed on this server: …", "This server only sends to: example.test."). The delta adds them to `GET /settings`.
11. **The Alerts page has no "New alert"**: an alert starts from a widget. The Reports tab has "New report" in the page header. This change follows the mockup.
12. **No run history screen** is drawn, though the API serves `/runs`. It is out of scope until the designer answers (open question 3).

## Decisions

1. **Components.** Every component in the list is a new export of `@paneloom/design-system` with props and slots only: no router, no fetch. Each has a story in both themes (`design-system-docs`) and is covered by the axe run. The new icons are Lucide (`bell`, `mail`, `webhook`, `play`, `send`, `pause`) in the existing `icons.tsx` wrapper, 16 px, `aria-hidden`. `ellipsis` and `copy` come from the existing `Menu` trigger and `CopyButton`. `Checkbox` is not a new component. The webhook and card options use a native `input type="checkbox"` styled as the designer's 16 px box (unchecked: `border-control`; checked: `accent-fill` with the check in `icon-inverse`), so the keyboard and the label come from the platform. `Disclosure` is a `button` with `aria-expanded` and `aria-controls`. `DayPicker` is seven `button`s with `aria-pressed`, each named by the full day name, inside a `group` labelled "Days". The coded components go to the designer for review in their own pull request (owner decision a).

2. **The rule for `usedBy`, and why.** `usedBy` is `{ alerts, reports }`: the jobs attached to the destination that the caller can see at `edit`. The predicate is `visibleJobs`, the same one that filters `GET /alerts` and `GET /reports`, so an `admin` (who sees every job) gets the full count.
   - *Why not the full count for everyone.* `GET /webhooks` needs only `editor`, and destinations are global, not scoped to a dashboard (per-resource-access decision 13). A full count would tell an editor that jobs exist on dashboards hidden from them. Watching the number change would also tell them when such a job was created or deleted. That is the side channel `resource-access` "What a caller cannot see does not exist" forbids.
   - *Why not "nothing for editors".* An editor picks a destination in the alert form, and the number of their own jobs that use it is useful and harmless. Counting the visible jobs gives the number the editor would find by filtering their own lists, never more.
   - *What an undercount costs.* An editor may read "Not used" while hidden jobs use the destination. An editor cannot delete, rename or rotate a destination, so no destructive action rests on the number. The admin, who can, gets the full count, and the `409 webhook_in_use` refusal stays the authority at delete time.
   - *Per-resource access is unchanged.* `GET /webhooks` and `GET /webhooks/{id}` never answer `404` or `403` because of jobs; an unknown or malformed destination id stays `404 webhook_not_found`. A job id never appears in `usedBy`. `webhook_in_use` (admin only) gains `jobs: [{ id, kind, name }]` next to `jobIds`. An admin sees every job, so the names leak nothing.

3. **The `jobs` block of `GET /settings`** is present for `editor` and `admin` and absent for `viewer`. A viewer has no job screen, and the role table answers `403` to every job route for them. The block tells the forms what the server can send: `email.available` (SMTP is configured), `email.allowedDomains` (`SMTP_ALLOWED_DOMAINS`; empty means any domain), `webhooks.available` (`WEBHOOK_ALLOWED_HOSTS` is not empty), `webhooks.allowedHosts` (`host`, or `host:port` when the port is not 443, in the configured order), and `minPeriodMinutes`. None of these is a secret: the hosts and domains are deploy settings that the designer's texts show to editors anyway. No SMTP host, user, sender or password is in it.

4. **Data flow per screen.** The UI writes nothing that the existing routes do not already accept.
   - *Dashboard (editor, admin).* With the dashboard, `GET /alerts?dashboardId=<id>&limit=200` (following `next`) gives each widget's AlertBell state. The worst state among the enabled alerts wins: `error`, then `triggered`, then `ok`. A paused alert raises no colour, so a widget whose alerts are all paused shows the `ok` bell. A viewer makes no call and sees no bell. The Alerts tab filters the same list by `widgetId`. Create is `POST /alerts`, edit is `PATCH /alerts/{id}` with only the changed keys, Pause and Resume are `PATCH { enabled }`, Delete is `DELETE`, Run now is `POST …/run`, and Send test is `POST …/test`. After each write, the list is read again. `GET /webhooks` fills the Webhooks section, and `GET /settings` gives `jobs`.
   - *Alerts page.* `GET /alerts?limit=200` (following `next`; at most `JOBS_MAX`) is sorted on the client: triggered, error, ok, paused, then by name. A row links to `#/dashboards/<dashboardId>/alerts/<widgetId>/<alertId>`.
   - *Reports page.* `GET /reports?limit=200` (following `next`) is sorted: error, ok, paused, then by name, as the mockup orders it. "New report" and a row open the report dialog. The Dashboard select of a new report is filled from `GET /dashboards`, and its cards from `GET /dashboards/{id}`, keeping the `KpiCard` widgets in layout order. "Preview email" is `POST /reports/{id}/run`.
   - *Settings · Webhooks.* `GET /webhooks`. Add is `POST`, then the secret dialog. Rename and Change URL are `PATCH`. Rotate secret is `POST …/rotate`, then the secret dialog. Send test is `POST …/test`. Delete is `DELETE`. Only an admin sees these actions.

5. **States in words.** `JobState` always shows the word: "OK", "Triggered", "Error", "Paused". A paused job shows "Paused" whatever its stored `state`. The dot is decoration (`aria-hidden`). A row's accessible name holds the state word first.

6. **Error-class and pause texts.** The designer has not given them (open questions 1 and 2). "Source unreachable" (`source_unreachable`) is the only drawn one. Until she answers, the frontend keeps one table, `job-texts.ts`, with an interim sentence per word, listed below. A test pins that every `RunClass` and every `disabledReason` has an entry and that the drawn text is exact. The interim texts are a proposal for her and are not fixed by this change; the task that ships them is WAITING.

   | `lastErrorClass` | Interim text |
   | --- | --- |
   | `source_unreachable` | Source unreachable (drawn) |
   | `query_timeout` | Query timed out |
   | `budget_exceeded` | Query budget used up |
   | `busy` | Server busy |
   | `column_hidden` | Uses a hidden column |
   | `query_rejected` | Query refused |
   | `query_too_expensive` | Query too expensive |
   | `widget_gone` | Widget removed |
   | `not_alertable` | Widget can't be watched |
   | `not_reportable` | Not a KPI card |
   | `measure_gone` | Measure removed |
   | `not_numeric` | Not a number |
   | `truncated` | Too many rows |
   | `no_widgets` | No cards to send |
   | `no_data` | No data |
   | `timeout` | Took too long |
   | `internal` | Internal error |

   | `disabledReason` | Interim text |
   | --- | --- |
   | `manual` | Paused |
   | `creator_token_revoked` | Its creator's token was revoked |
   | `access_lost` | Its creator lost access to the dashboard |
   | `invalid_schedule` | Its schedule could not be read |

7. **Values.** Numbers are formatted with the catalog's `formatReading` and the widget's `display` (the same rules as the card). Thresholds go through the same function, and the operator is shown as a sign (`>`, `≥`, `<`, `≤`, `=`, `≠`). A line chart's condition names the point when it is `previous`: "Revenue (previous point) < 5,000". The threshold field takes a number in the widget's unit; for a percent, `3` means 3 % and is sent as `0.03`. Times are local: "09:12" today, "Nov 12" earlier, "4 min ago" for checks (the app's `relativeTime`). A report's "Next" is `nextRunAt` shown in the report's own time zone.

8. **Errors from the server go under their field.** The JSON Pointer `path` of a `400` issue or a `422` maps to the form field (`/name`, `/condition/threshold`, `/schedule/everyMinutes`, `/recipients/<i>`, `/webhookIds/<i>`, `/widgetIds/<i>`, `/schedule/weekdays`, `/schedule/time`, `/timezone`, `/renotifyMinutes`, `/url`). An issue whose field is hidden inside a collapsed Advanced section opens that section. A `422` without `path` (`not_alertable`, `channel_unavailable`, `webhook_blocked`) and a `409` (`jobs_limit`, `webhooks_limit`, `webhook_name_taken`, `access_lost`) show a `Notice` `error` above the footer. `webhook_name_taken` goes under Name. A `429 rate_limited` shows a `Notice` `warning` with the wait from `retry-after`. The server message is never shown as is; the Figma texts are used where they exist.

9. **Accessibility** (WCAG 2.2 AA, as the design system's CI checks it).
   - Colour is never the only signal: the state word, the bell's `aria-label` ("Alerts: 1 triggered", "Alerts: all OK", "Alerts: 1 can't be checked"), an invalid chip's message under the field, and a paused row's text.
   - The lists are `table`s with column headers ("State", "Alert", …). The name cell holds the link, stretched over the row. The ⋯ is a sibling button, not inside the link.
   - Focus: the inspector's rules stand (focus to the panel on open, back to the opener on close, which is the bell when the bell opened it). Opening the form moves focus to Name, and Cancel or Save returns it to the list's "New alert" or to the edited item. A dialog that opens focuses its first field, and the secret dialog focuses Copy. After a delete, focus goes to the list heading.
   - Keyboard: Enter, comma or space adds a chip; Backspace on an empty input selects the last chip, and Backspace again removes it. The day toggles and the segmented controls follow their patterns. The Disclosure opens with Enter and Space. Esc closes a dialog, except `webhook-secret`.
   - Live results: a Run now or Send test result is a `Notice` with `role=status` (info, success) or `alert` (warning, error).

10. **Responsive.** Figma draws 1440 only. The inspector keeps its rules: pushes the canvas on desktop, sits over it on tablet, and is a full-screen sheet on a phone. The report and webhook dialogs are full width with 16 px margins on a phone (the `Dialog` rule), and their body scrolls between the header and the footer. The list pages keep the 1200 page. Below 900 px, Checks and Sends to are hidden. Below 640 px, a row shows the state, the name and the Last value only, and ⋯ stays. This is a proposal (open question 7).

11. **Role gating.** A viewer gets no Alerts nav item, no bell, no Alerts tab, no Webhooks tab and no `#/alerts` route (it answers the not-found page, as `#/settings/access-tokens` does for a non-admin). An editor gets all of these, but Webhooks has no "Add webhook" and no ⋯. An admin gets everything. A row of a job whose dashboard became hidden is not in the list (the API leaves it out). A link to it opens the dashboard's own not-found page.

12. **Routes.** `#/alerts` (the Alerts tab), `#/alerts/reports`, `#/settings/webhooks`, `#/dashboards/<id>/alerts/<widgetId>` (the widget's list of alerts) and `#/dashboards/<id>/alerts/<widgetId>/<alertId>`, which opens the dashboard with that widget selected, its Alerts tab open and that alert's form open. The alert id is needed because a widget can hold several alerts. An alert id that is unknown, of another widget, or hidden (`404 alert_not_found`) opens the widget's list instead; the page never says which of the three it was. An unknown widget id opens the dashboard with nothing selected.

## Open questions

These go to the designer, batched in the pull request, together with the questions the lead listed. The answers become a corrections change.

1. The texts for `disabledReason` (`manual`, `creator_token_revoked`, `access_lost`, and `invalid_schedule`, which the hand-off did not list).
2. The texts for the 17 error classes (`lastErrorClass`).
3. Is run history (`/runs`) in scope, and where?
4. The cooldown default is 1 h in the API, which matches her summary "quiet for 1 h". Please confirm that it is not Off.
5. The Run now texts for "not met", `no_data` and `error`. Only "met" is drawn: "Revenue (previous point) is 4,310. The condition is met. Nothing was sent: this was a dry run."
6. How Send test shows its per-channel results (`sent`, `failed`, `blocked`), and where a Run now or Send test started from a row's ⋯ on the Alerts or Reports page shows its result.
7. The narrow layouts of the three lists and of the inspector form (decision 10 is a proposal).
8. The delete confirmations for an alert, a report and a destination, the Rename dialog of a destination, the title of the secret dialog after Rotate secret, and the texts of the `webhook_blocked` reasons (`too_long`, `invalid`, `scheme`, `userinfo`, `query`, `host_is_ip`, `host_not_allowed`, `port_not_allowed`) and of "webhooks off on this server".
9. The body line of the empty Reports tab ("No reports yet" and "New report" are given), and what the Alerts tab shows when there are no alerts but there are reports (the drawn heading is "No alerts or reports yet").
10. The Last value of a paused alert: "—" as drawn, or the last value read.
11. Should the report preview run when Edit report opens, as the frame suggests, or only on "Preview email"? A run costs a run slot, the source budget and a job action, so this change runs it on the click.
12. The `EmptyState` `page=alerts` body says "A report starts from the dashboard menu: ⋯ → Email report." That menu item is WAITING and not built by this change. Should the sentence point at Alerts → Reports → New report until the item exists?
13. Some option labels are written out from short forms in her descriptions, and this change uses the long forms:
    - Quiet time: "15 min · 1 h · 6 h · 1 day · 1 week" becomes "15 minutes", "1 hour", "6 hours", "1 day", "1 week".
    - Remind while triggered: "every hour · 6 hours · day" becomes "Every hour", "Every 6 hours", "Every day".
    - Trigger after: "1 check in a row" is the singular of the drawn "2 checks in a row".

    Please confirm them.
