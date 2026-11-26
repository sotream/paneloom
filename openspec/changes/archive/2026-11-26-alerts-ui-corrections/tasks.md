Spec first; the code follows in the open pull requests of `alerts-ui`. The boxes below are ticked in those pull requests, not in the pull request of this change.

## 1. Spec

- [x] 1.1 This change: proposal, design with the open questions, tasks, deltas (spec only)

## 2. Apply the texts and behaviours

- [x] 2.1 #450 (screens): `job-texts.ts` gets every text of `alerts-screens` "The words of the job screens" and `settings-screen` "The Webhooks tab", replacing the interim ones; the test that pins every `RunClass` and `disabledReason`
- [x] 2.2 #450: the pause and error Notices above the alert form and the report dialog; Run now under the condition; Send test lines per channel; the limits; "Who may resume a paused job"
- [x] 2.3 #450: "The result of a row's action" on the Alerts, Reports and Webhooks pages; the delete dialogs, the "is in use" variant opened from `usedBy`, Rename, "New signing secret", the `webhook_blocked` texts, webhooks off by role
- [x] 2.4 #450: the empty Reports tab body; "No alerts yet" with reports and no alerts
- [x] 2.5 #450: `dashboard-header.tsx` menu order and "Email report…", opening `ReportDialog` with the dashboard chosen (one optional prop); `dashboard-header.test.tsx` and the other menu-order tests follow
- [x] 2.6 #448 (components), where a component owns the text: `AlertItem` line 3 (no line for a `manual` pause, " (n×)" only above 1) and the Sends to accessible name of the rows ("Sends to in words")

## 3. `alerts-ui` boxes this change closes

- [x] 3.1 `alerts-ui` 6.1 (`disabledReason` texts): done once 2.1 and 2.2 are applied
- [x] 3.2 `alerts-ui` 6.2 (the 17 error classes): done once 2.1 is applied
- [x] 3.3 `alerts-ui` 6.3 (run history): closed as out of scope (out of the MVP); nothing to build
- [x] 3.4 `alerts-ui` 6.4 (Run now, Send test, a row's result): done once 2.2 and 2.3 are applied
- [x] 3.5 `alerts-ui` 6.5 (deletes, Rename, the secret title, `webhook_blocked`, webhooks off): done once 2.3 is applied
- [x] 3.6 `alerts-ui` 6.6 (empty states): done once 2.4 is applied

## 4. Still waiting for the designer

- [x] 4.1 **WAITING**: `alerts-ui` 6.7 (narrow layouts) and 6.8 (the nav count badge), with her review of #448 (Ticked at archive: 6.8 answered on #517 and built; 6.7 closed by #529.)
- [x] 4.2 **WAITING**: the report dialog's "Dashboard prefilled" variant (the rest of `alerts-ui` 6.9); until then, the dialog with the dashboard chosen (Ticked at archive: built by `report-dialog-prefilled` (#678).)
- [x] 4.3 **WAITING**: the open questions of this change's design (Ticked at archive: the owner closed the 7 questions on 20 November (`alerts-review-448` design).)
