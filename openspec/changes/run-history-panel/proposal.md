## Why

The API already serves the runs of each alert and report (`GET /alerts/{id}/runs`, `GET /reports/{id}/runs`, `jobs-api`), but no screen shows them. In issue #746 the designer drew a run history side panel opened from Monitoring. This answers open question 3 of `alerts-ui` ("Is run history in scope, and where?"): yes, as a side panel opened from the row menu.

## What Changes

- The row ⋯ menu on Monitoring → Alerts and → Reports gets **Run history**, between Send test and Pause/Resume.
- It opens a 440 px side panel at the right, over the list (`shadow-popover`), full height under the top bar. The row stays highlighted while it is open. × and Escape close it. Alerts and reports use the same panel.
- The header shows the job name and "Run history · <dashboard> · <widget>" (or "· N cards"). The summary shows the `JobState`, "since … · last value …", and the rule in words.
- Runs are listed newest first and grouped by the day of `scheduledFor` in the viewer's time zone (Today, Yesterday, "Nov 25"). They load 50 at a time, with "Load older runs". A caption under the list comes from `RUNS_KEPT` (100).
- `RunRow` shows the time, the status (`JobState` of `stateAfter`, or a `RunTag`: Run now, Skipped, No data, Partial), "OK → Triggered" when the state changed, a value line, a note line about the notice, and mail/webhook icons (`status-error` when a delivery failed).
- `RunGroup` folds consecutive quiet scheduled checks into one line ("12 checks until 08:45 · OK, nothing sent"). Folding happens in the browser, never across a day.
- Details open under a run: Checked/due, Value with condition, Tries, one line per channel (reusing `channelStatus`), Dashboard version, the report's Cards, and "Open widget" or "Preview this email".
- A job with no runs shows "Not checked yet. The first check is at 10:15." (or the report's text).
- No API change. Every field used is in the existing runs list: `scheduledFor`, `startedAt`, `trigger`, `status`, `attempts`, `errorClass`, `dashboardVersion`, `value`, `conditionMet`, `stateBefore`, `stateAfter`, `suppressed`, `items`, and `deliveries` (`channel`, `target`, `event`, `status`, `attempts`, `errorClass`, `sentAt`). The panel also reads the job view and `GET /webhooks` (for destination names).

## Capabilities

### New Capabilities

- `run-history`: the menu item (it extends `alerts-screens` "The Alerts page" and "The Reports page" without restating them), the panel, the header and summary, the list, a run row, folding, and details.

### Modified Capabilities

- `alert-components`: added "RunRow, RunTag and RunGroup".

## Archive order

Nothing is modified, so there is no ordering constraint. The panel sits on the Monitoring page of `list-page-layout`, so archive after it to keep the names consistent.

## Impact

- `packages/design-system`: `RunRow`, `RunTag`, `RunGroup` and `RunHistoryPanel`, with stories (light and dark) and tests.
- `packages/frontend`: `screens/Alerts.tsx` (the menu item, the panel), `api.ts` (the run types, read only), `job-texts.ts` (the run words, `RUNS_KEPT`).
- `docs/ui.md`, `CHANGELOG.md`.
- No backend change.

## Open questions

These are design inputs the runs list does not give us. We ask before any API change.

1. **Webhook failure text (owner/designer).** Her example "the server answered 502" needs the HTTP status. A delivery has only `errorClass` (for example `5xx`). We show the words `channelStatus` already uses ("Failed after 3 tries: the receiver had an error"). Should the API add the status code to a delivery?
2. **"More than 6 hours later" (owner).** The 6 hours is `JOBS_MISFIRE_GRACE` (default 360 minutes, configurable), and no view returns it. We use the fixed text, which is wrong on a server with another setting. Expose the value, or reword the note so it has no number (designer)?
3. **Skip reason and fold count (owner).** `jobs-api` says these "wait with run history". The store holds them in the run's outcome, but the runs list does not return them. We need neither: a skip is always `missed`, and the design does not show a count. Do we leave the API as it is?
4. **Reminder interval (designer/owner).** "Reminder sent: triggered for over an hour" uses the alert's current `renotifyMinutes`. The run does not record the value at the time, so an interval changed later gives the new value. Is that acceptable?
5. **"Preview this email" (designer).** The preview reads today's data, not the data of that past run, and past emails are not stored. Should the button open today's preview, as specified here, or be dropped from past runs?
6. **Value line for other cases (designer).** She gave words only for `>` and the trigger/still/back cases. We use "under" for `<` and `≤`, the sign for `=` and `≠`, and the value alone for an ordinary check that stays OK. Confirm or give words.
7. **Report summary (designer).** She gave only "failed today at 07:00". For ok, partial, skipped and not-yet-run reports we reuse the Last sent cell words of the Reports page. Confirm.
8. **Unstated texts (designer).** We had to choose words for these:
   - a delivery still pending: "Sending to …";
   - a deleted webhook destination: "a deleted webhook";
   - quiet runs that stay triggered outside quiet time: "still triggered, nothing sent";
   - the load failure: "The run history could not be loaded." with "Try again".

   We also made the panel full width below 480 px. Confirm or replace any of these.
