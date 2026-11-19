## Context

The designer's answers of 19 November close `alerts-ui` tasks 6.1, 6.2, 6.4, 6.5 and 6.6, decide 6.3 and the dashboard menu item of 6.9, and answer the open questions of `alerts-ui` design. Her rules for every text: a sentence starts with a capital letter; a short label has no full stop and a sentence has one; a server's text is never shown; every error sentence says what to do or what happens next. The texts she marked as already drawn in Figma ("Source unreachable", the met text of Run now, "No reports yet", "New report", the `host_not_allowed` text, "No alerts or reports yet") are unchanged.

`alerts-ui` 6.7 (narrow layouts) and 6.8 (the count badge on the Alerts nav item) still wait; she gives them with her review of #448.

## Decisions

1. **Her texts are the spec's texts.** Every text of her sections 1 to 9 is in the deltas as written, with the interim texts of `alerts-ui` design decision 6 replaced. The frontend keeps one text table, and a test pins that every `RunClass` and every `disabledReason` has its texts.

2. **"Email report…" opens the existing dialog with the dashboard chosen.** Her prefilled variant of the report dialog is not drawn yet. The dialog of #450 (`packages/frontend/src/screens/report-dialog.tsx`) keeps the chosen dashboard in one state, `useState(report?.dashboardId ?? "")`, and loads that dashboard's KPI cards from it. Passing a dashboard id from the dashboard menu is one optional prop and one import in `dashboard-header.tsx`; nothing else changes. That is trivial, so the menu item ships now, and the Dashboard select stays editable. Because the item ships in the same work, the sentence of `EmptyState` `page=alerts` about "⋯ → Email report" stays (her answer 12), and her interim sentence "Start one from Alerts → Reports → New report." is not used. When she draws the prefilled variant, it is a later correction.

3. **Copy for AI stays in the dashboard menu.** Her order "Copy link, Email report… · Rename, Duplicate, Version history · Delete dashboard" does not name Copy for AI, which the living `app-navigation` and the code have. Removing an action is not a text decision, so it stays, in the first group after Copy link. This is asked again (open question 1).

4. **Danger dialogs keep "This can’t be undone."** `dialog-notice` "The danger dialog" requires that ending, and her delete texts do not have it. The alert, report and destination confirmations are her sentence followed by "This can’t be undone." The "is in use" variant deletes nothing, so it has neither that ending nor a danger button: only Close. Asked again (open question 2).

5. **The "is in use" names without a delete.** She decided that the dialog opens in the "is in use" variant when the admin's `usedBy` counts a job, without trying to delete. `usedBy` holds counts only, so the names come from `GET /alerts` and `GET /reports` filtered on the destination id in `webhookIds`; an admin sees every job, so the list is complete and nothing new is exposed. A `409` `webhook_in_use` (a job attached since the list was read) turns the plain dialog into the same variant with the refusal's `jobs`.

6. **Who may resume.** An editor's `PATCH` keeps the creator, so Resume on `creator_token_revoked` or `access_lost` would pause again at the next claim; it is not offered to an editor. An admin's `PATCH` is a takeover (`api/jobs.ts` restamps the creator), so the admin is offered Resume, and the form text says "Resume it to run it as you." The form has no Resume button today, so the rule is about the ⋯ of `AlertItem`, `AlertRow` and `ReportRow`.

7. **The result of a row's action.** For Run now she gave one example, "Orders today below 100: the condition isn't met. Nothing was sent: this was a dry run.", which leaves out the value sentence. The other row results are the name, a colon and the form's text with its first letter in lower case. Asked again for the cases she did not show (open question 3).

8. **Run history is out of the MVP.** `alerts-ui` 6.3 is closed as out of scope. `skipReason` and `folded` on the runs lists stay unbuilt. The last check of a row and the line "Not sent: quiet time" stay (open question 4 for where and from what).

9. **Where Run now's result goes.** She places it under the condition, not above the footer as `alerts-ui` said. The Notice keeps its title "Run now". Send test's Notice is above the footer.

10. **" (n×)" only for a streak.** She writes "(3×)" when several checks in a row failed, so it is shown when `failedChecks` is above 1.

## Her answers to the open questions of `alerts-ui`

- **4.** The default quiet time is 1 hour, as the API has. No change.
- **10.** A paused alert's Last value is "—", with the pause reason below. A `manual` pause has nothing below.
- **11.** The report preview runs only on a click on Preview email. No change.
- **12.** The sentence "A report starts from the dashboard menu: ⋯ → Email report." stays if the menu item ships in the same work; it does (decision 2).
- **13.** The long forms are confirmed: "15 minutes", "1 hour", "Every 6 hours", "1 check in a row". No change.

## Open questions

These go to the designer through the owner, batched.

1. Copy for AI is not in the new dashboard menu order. It stays after Copy link (decision 3). Is that its place?
2. Should the delete confirmations of an alert, a report and a destination end with "This can’t be undone." as `dialog-notice` requires (decision 4), or should that rule change for them?
3. The row results other than Run now's "not met": the met, no data and error results of Run now, and Send test, from a row. This change uses "<name>: <form text, first letter in lower case>".
4. "Not sent: quiet time": where it is drawn, and from what. No field of the alert view says that the last trigger was held back by the quiet time (the view has `state`, `stateSince`, `lastCheckedAt`, `lastValue`, `lastErrorClass`, `failedChecks`). With no new API field allowed, the line is not specified until the source of it is known.
5. A blocked webhook in a test result names its rule in `class`. Two rules that the URL check never answers have no text: `address_blocked` (the host resolved to a blocked address) and `body_too_large`. Until she gives them, they use the text of `host_not_allowed`.
6. A destination's own Send test (Settings · Webhooks ⋯) has one channel. The rule gives "Ops channel: test sent to 1 webhook." Is that right?
7. A paused report: its row has no Last value cell for the reason. Is the reason shown in the row (under Last sent or Next), or only in the dialog?
