## Why

`alerts-ui` (#445) left the texts of the job screens and a few behaviours waiting for the designer (its tasks 6.1 to 6.6 and 6.9, and its open questions 1 to 13). She answered on 19 November, checked against `main` at 45fc513. A merged change is not edited, so her decisions and her exact texts are recorded here as a delta on top of `alerts-ui`. Spec only; the screens pull request (#450) and the components pull request (#448) apply it.

## What Changes

- **Pause reasons** (`disabledReason`): the row text under "—" and a `Notice` warning above the alert form and the report dialog, by role. A `manual` pause shows nothing more.
- **Resume**: on `creator_token_revoked` and `access_lost` an editor is not offered Resume anywhere; an admin's Resume is a takeover and is offered.
- **The 17 error classes**: a short text for the rows and items, a sentence for a `Notice` error above the form. " (n×)" only when more than one check in a row failed.
- **Run now and Send test**: the result texts and tones; Send test is one Notice with a line per channel when not everything was sent.
- **A row's ⋯ action**: its result is a Notice above the table that starts with the job's name, with `role=status` or `role=alert`; focus stays on the ⋯.
- **Deletes**: the alert and report confirmations; a destination's dialog, and its "is in use" variant, which opens straight away when the admin's `usedBy` counts any job.
- **Webhooks**: the Rename dialog, the secret dialog titled "New signing secret" after Rotate, the eight `webhook_blocked` reasons, "webhooks are off" by role, the limits.
- **Empty states**: the body of the empty Reports tab; "No alerts yet" when there are reports but no alerts.
- **Sends to in words** for a screen reader.
- **Dashboard ⋯ menu**: Copy link, Copy for AI, Email report… · Rename, Duplicate, Version history · Delete dashboard. Email report… opens the existing report dialog with the dashboard chosen (design decision 2).
- **Run history** (`alerts-ui` 6.3) is out of the MVP and is closed as out of scope. The last check and the line "Not sent: quiet time" stay.
- Her answers to `alerts-ui` open questions 4, 10, 11, 12 and 13 (design).

No API field, route or body key is added. Where a text needs data the API does not give, it is an open question in the design.

## Capabilities

### Modified Capabilities

- `alerts-screens` (added by `alerts-ui`, not yet archived): "The Alerts tab", "The Alerts page", "The Reports page", "The report dialog", "Rate limits and lost access in the job actions"; added "The words of the job screens", "Who may resume a paused job", "The result of a row's action", "Deleting an alert or a report".
- `alert-components` (added by `alerts-ui`): "AlertItem and AlertsPanel", "The list rows"; added "Sends to in words".
- `settings-screen`: "The Webhooks tab" (added by `alerts-ui`).
- `app-navigation`: "Dashboard page header". It restates the text of the pending `app-shell` delta of that requirement with the new menu, so it applies after `app-shell`.

## Impact

- Code later, in the open pull requests: `packages/frontend` (`job-texts.ts`, the alert form, the report dialog, the Alerts, Reports and Webhooks screens, `dashboard-header.tsx`) in #450; `packages/design-system` where a component owns a text (`AlertItem` line 3, the Sends to name of the rows) in #448.
- The tester's browser suite #451 changes where listed in the pull request.
- No backend change, no migration.
