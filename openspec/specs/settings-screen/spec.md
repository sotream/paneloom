# settings-screen Specification

## Purpose
TBD - created by archiving change add-app-frontend. Update Purpose after archive.

## Requirements

### Requirement: Where data goes

`#/settings` (the Data & privacy tab) SHALL load `GET /api/v1/settings` and show a section whose visible `h2` is "What goes to the model" (text style `heading`; it replaces the heading "Where your data goes", the separate Model row, the "Location:" line, the bullet list of categories, the sentence "Query results are never sent to the model." and the warning Notice of an allowed remote model). Under the heading is one intro line: for a remote model "<model name> by <provider>, a remote service at <target>. Everything marked Sent goes there." ("Claude Sonnet 5.5 by Anthropic, a remote service at api.anthropic.com. Everything marked Sent goes there."), for a local model "<model name> through <provider>, on this server at <target>. Everything marked Sent stays on this server." (not "by": the provider of a local model does not make it). When `model.target` is absent (a viewer or editor) the intro has no " at <target>". `<model name>` and `<provider>` are written as before: a model id of the form `claude-<family>-<major>-<minor>` is "Claude <Family> <major>.<minor>", any other id as the server gives it, and a provider id with its usual name (`anthropic` is "Anthropic", `ollama` "Ollama"); `<target>` is `model.target`. Below the intro is one list of `SettingsRow`s (`settings-components`), in this order, each with its help inside the row:

| Label | Control | Help |
| --- | --- | --- |
| Request text | `control=status` "Always sent" | "What you type in Ask AI." |
| Table and column names | `control=status` "Always sent" | "With column types, so the model can write queries." |
| Sample values | `control=switch` (for an admin, on from `includeSamples`) | "Up to 5 example values per column help the model, and they leave this server if the model is remote." |
| Category values | `control=switch` (`categoryValues`) | "The distinct values of columns that hold at most 20 short values, such as a status. Never from hidden columns or columns that look personal." |
| Row counts and data checks | `control=switch` (`qualitySignals`) | "How many rows each table has, whether an id column repeats, and whether a number column has negative or zero values. Counts and yes or no only, never a value. Never from hidden columns or columns that look personal." |
| Query results | `control=status` "Never sent" | "The model never sees the rows a query returns." |
| Hidden columns | `control=value` "<N> columns" ("1 column"), for every role | "Their values are never sent. Hide a column in View data of its source. Columns whose names look like passwords, tokens or card numbers are always hidden too." |

`<N>` is `redactColumnsCount` of `GET /api/v1/settings` (`sources-api`): the number of entries of the hidden-columns list (`*.email` is one), not the columns they hide; the names hidden by the built-in pattern are not counted. When `location` is `remote` and `allowRemote` is false it SHALL show `role="alert"` "This server is set to use a remote model, which is not allowed. Set MODEL_ALLOW_REMOTE on the server to allow it." (an error Notice; unchanged). A remote model that is allowed shows no warning colour and no Notice: the intro line says it. A failed load shows `role="alert"` "The settings could not be loaded." and "Try again".

#### Scenario: Local

- **GIVEN** `SET`
- **THEN** the heading "What goes to the model", the intro "llama3.1:8b through Ollama, on this server at 127.0.0.1:11434. Everything marked Sent stays on this server.", the rows "Request text" and "Table and column names" with "Always sent", "Sample values" with its switch off, and "Query results" with "Never sent" are shown, with no alert

#### Scenario: Remote, not allowed

- **GIVEN** `model.location` `remote`, `allowRemote` false
- **THEN** the alert about `MODEL_ALLOW_REMOTE` is shown and the intro says "a remote service at <target>" for an admin

#### Scenario: Remote, allowed

- **GIVEN** `allowRemote` true, `provider` `anthropic`, `model` `claude-sonnet-5-5` and target `api.anthropic.com`
- **THEN** the intro reads "Claude Sonnet 5.5 by Anthropic, a remote service at api.anthropic.com. Everything marked Sent goes there.", and there is no alert and no Notice

#### Scenario: One list

- **WHEN** an admin opens the tab
- **THEN** the seven rows are in the order of the table, each help paragraph is in its row, and the page has no bullet list, no separate Model row and no visible "Where your data goes"

### Requirement: Sample values and hidden columns

For an admin the Sample values row SHALL carry a `Switch` labelled "Sample values" (on from `includeSamples`) that applies at once (see "Settings that apply at once are switches" in `form-components`), as do "Category values" and "Row counts and data checks". Toggling a switch SHALL call `PUT /api/v1/settings` with `{ includeSamples, categoryValues, qualitySignals }` (the new value of the switch, the saved other values, no `redactColumns`) and update the rows from the answer; it SHALL NOT show a "Settings saved." Notice: the switch state is the confirmation. On failure the switch goes back and its row shows the error line of `SettingsRow` (`settings-components`) in place of its help: "The setting was not saved and is unchanged. Use the switch to try again." (a `400`: "The setting was not saved and is unchanged."). There is no "Columns to hide" textarea and no "Save hidden columns" button: the Data & privacy tab shows the hidden columns as the read-only row "Hidden columns" (see "Where data goes"), and a column is hidden or shown by an admin with the "Hide from model" switch in View data (`source-screens`, "Data overview"), which calls the same `PUT` with the changed `redactColumns`. Only the row that failed shows a message; there is no Notice under the list.

#### Scenario: Toggle

- **GIVEN** `includeSamples` is false and `redactColumns` is `["email"]`
- **WHEN** the admin turns the "Sample values" switch on
- **THEN** the call body is `{ includeSamples: true, categoryValues: <saved>, qualitySignals: <saved> }`, no "Settings saved." shows, the switch is on, and the row "Hidden columns" still reads "1 column"

#### Scenario: Save hidden columns

- **WHEN** an admin opens Data & privacy
- **THEN** there is no textarea "Columns to hide" and no button "Save hidden columns", and the row "Hidden columns" reads "2 columns" for `["email", "leads.name"]`

#### Scenario: Validation

- **GIVEN** `redactColumns` already holds 100 entries
- **WHEN** an admin turns "Hide from model" on for one more column in View data
- **THEN** the `PUT` is answered `400`, the switch goes back and the row shows "The setting was not saved and is unchanged." under it, with no "try again"

#### Scenario: Failure keeps the form

- **GIVEN** the `PUT` of a privacy switch answers `400`
- **THEN** the switch is back to its saved state, its row shows "The setting was not saved and is unchanged." in place of its help, and no other row and no Notice shows a message

### Requirement: Turning a privacy switch on with a remote model asks first

Source: the owner's decision of 2026-11-16 for the privacy switches. Turning "Sample values", "Category values" or "Row counts and data checks" OFF SHALL apply at once, with no dialog. Turning one ON while the configured model is local (`model.location` is `local`) SHALL also apply at once. Turning one ON while the configured model is remote (`model.location` is `remote`) SHALL first open an alert dialog and SHALL NOT call `PUT /api/v1/settings` until it is confirmed. The dialog SHALL be titled "Send sample values to <target>?" or "Send category values to <target>?" (`<target>` is `model.target`), SHALL say "Sample values will be sent to <target>." or "Category values will be sent to <target>." (plain sentences, the target as the settings screen already shows it), and SHALL have the buttons "Turn on" and "Cancel", with focus starting on Cancel. Cancel, Escape and a click on the scrim SHALL close it, leave the switch off (it never showed on) and send nothing. "Turn on" SHALL close the dialog, show the switch on at once and save as for any switch; if the save fails the switch SHALL go back to off and its row SHALL show the error line of `SettingsRow` (`settings-components`). Focus SHALL return to the switch when the dialog closes. While the dialog is open or a save is in flight a second toggle SHALL be ignored.

#### Scenario: Off applies at once

- **GIVEN** `includeSamples` is true and the model is remote
- **WHEN** the admin turns the "Sample values" switch off
- **THEN** no dialog opens, the call is `PUT /api/v1/settings` with `includeSamples: false` and the saved other values, and no "Settings saved." shows

#### Scenario: On with a local model

- **GIVEN** `includeSamples` is false and `model.location` is `local`
- **WHEN** the admin turns the switch on
- **THEN** no dialog opens and the call is made at once with `includeSamples: true`

#### Scenario: On with a remote model, confirmed

- **GIVEN** `includeSamples` is false, `model.location` is `remote` and `model.target` is "api.example.test"
- **WHEN** the admin turns the switch on
- **THEN** an alert dialog "Send sample values to api.example.test?" opens with "Sample values will be sent to api.example.test.", focus on "Cancel", and no request has been made
- **AND WHEN** the admin presses "Turn on"
- **THEN** the dialog closes, the switch is on, the call is made with `includeSamples: true`, no "Settings saved." shows and focus is on the switch

#### Scenario: On with a remote model, cancelled

- **GIVEN** the same dialog is open
- **WHEN** the admin presses "Cancel" or Escape
- **THEN** the dialog closes, the switch is still off, no request was made and focus is on the switch

#### Scenario: Category values

- **GIVEN** `categoryValues` is false and the model is remote
- **WHEN** the admin turns "Category values" on
- **THEN** the dialog says "Category values will be sent to <target>." and the rest is as for sample values

#### Scenario: A failed save after confirming

- **GIVEN** the dialog was confirmed and the `PUT` fails
- **THEN** the switch goes back to off, its row shows "The setting was not saved and is unchanged. Use the switch to try again." in place of its help and the saved settings are unchanged

### Requirement: The General tab

Settings -> General SHALL show the theme as a `SettingsRow` with `control=segmented` labelled "Theme": a `SegmentedControl` with the options System, Light and Dark under the help line "System follows your device. The choice is kept in this browser only." (a choice kept in this browser only). The tab SHALL NOT show a "Model" section or a visible `h2`: the model is named in the intro of Data & privacy ("Where data goes").

#### Scenario: Theme

- **WHEN** the person selects Dark in the control
- **THEN** the theme is dark and "dark" is stored; selecting System clears the stored choice

#### Scenario: The model

- **GIVEN** the settings answer has `provider` `anthropic` and `model` `claude-sonnet-5-5`
- **THEN** the General tab shows no "Model" section and no link to Data & privacy, and the model is named only in the intro of Data & privacy, "Claude Sonnet 5.5 by Anthropic, ..."

### Requirement: Data & privacy for a non-admin

Settings -> Data & privacy SHALL show an `editor` or a `viewer` the same section "What goes to the model" and the same list of rows as an admin (`GET /api/v1/settings` gives them everything but the names in `redactColumns`, and the count `redactColumnsCount`), with "Sent" or "Not sent" as the `control=status` text of the rows "Sample values", "Category values" and "Row counts and data checks" in place of their switches, the rows "Request text", "Table and column names" and "Query results" unchanged, and the note "Only an admin can change what is sent." under the list. The row "Hidden columns" ("<N> columns") SHALL be shown to them too, with the count only and no names. It SHALL NOT show any other section. The admin's screen is unchanged by this requirement.

#### Scenario: A viewer

- **GIVEN** a `viewer` session and a settings answer without `redactColumns`, with `redactColumnsCount` 1, `includeSamples` false and `categoryValues` true
- **WHEN** `go("#/settings/data-privacy")`
- **THEN** the only section heading is "What goes to the model", "Sample values" reads "Not sent" and "Category values" reads "Sent", the note "Only an admin can change what is sent." shows under the list, the row "Hidden columns" reads "1 column" with no name, and there is no switch and no textarea

#### Scenario: An editor

- **GIVEN** an `editor` session
- **THEN** the screen is as for a viewer

#### Scenario: An admin

- **GIVEN** an `admin` session and `redactColumns` `["email", "leads.name"]`
- **THEN** the three switches show, the row "Hidden columns" reads "2 columns" (the same row as for the others), there is no note "Only an admin can change what is sent." and no textarea

### Requirement: The Webhooks tab and its toolbar row

This requirement extends `app-navigation` "Settings tabs". Settings SHALL have a fourth tab, "Webhooks" (`#/settings/webhooks`), after Access tokens, for `editor` and `admin`; a `viewer` SHALL NOT see it. The tab SHALL show, top to bottom, the intro line, the toolbar row and the table of `WebhookRow`s from `GET /webhooks`, sorted by name.

#### Scenario: The action is in the toolbar row

- **WHEN** an admin opens `#/settings/webhooks` with webhooks on
- **THEN** "Add webhook" is the first item of the toolbar row, on the inset line, with "1 destination" after it, the intro line is above the toolbar row with no button on its row, and the tab bar holds the tabs only

#### Scenario: The heading is not drawn twice

- **WHEN** the Webhooks tab opens
- **THEN** the heading "Webhooks" is in the DOM and can take focus (focus stays on the tab after the switch), it is visually hidden, the region is named "Webhooks" for a screen reader, and the description line under it is visible

#### Scenario: The intro and the columns

- **WHEN** an admin or an editor opens the tab
- **THEN** Settings SHALL have a fourth tab, "Webhooks" (`#/settings/webhooks`), after Access tokens, for `editor` and `admin`. The tab SHALL hold the section heading "Webhooks", visually hidden (`pl-sr`) but kept in the DOM with `tabIndex={-1}` so it can take focus, which names the region for screen readers (after a tab switch focus stays on the tab, as on the other Settings tabs), and the line "Alerts and reports can post to these addresses. Each request is signed with the destination's secret. Only these hosts are allowed on this server: <hosts>." (`jobs.webhooks.allowedHosts` joined by ", "), which stays visible as the first thing on the tab, as a block above the table, with no button on its row.
- **AND** the table has these columns:

- **Destination**: the name, and the host, with the port when it is not 443. Never the path or the URL.
- **Used by**: "<n> alerts, <m> reports", with "alert" and "report" in the singular for 1 and a zero part left out ("2 alerts, 1 report", "1 alert"), or "Not used". The counts come from `usedBy`.
- **Secret**: "Created <date>", "Rotated <date>", or, while `previousSecretUntil` is in the future, "Rotated today · old secret valid until <time>".

### Requirement: The Webhooks actions of an admin

For an `admin` only, the tab SHALL show "Add webhook" as the first item of the toolbar row, not when `jobs.webhooks.available` is false, and a ⋯ on each row with "Send test", "Rename", "Change URL", "Rotate secret" and "Delete". An `editor` SHALL see the count only and no ⋯.

#### Scenario: An admin adds a destination

- **WHEN** an admin adds "Ops channel" with `https://hooks.example.test/in/ops`
- **THEN** `POST /webhooks` is sent, the "Webhook added" dialog shows the secret once and cannot be closed by Esc, and after Done the row reads "Ops channel" over "hooks.example.test", "Not used", "Created <today>"

#### Scenario: An editor

- **WHEN** an editor opens `#/settings/webhooks`
- **THEN** the rows are listed with Used by and Secret, the toolbar row has the count only, there is no Add webhook and no ⋯, and no URL is anywhere on the page

#### Scenario: The actions and their dialogs

- **WHEN** an admin uses the tab
- **THEN** - **The tab's action "Add webhook"** (secondary `m`, `plus` icon), the first item of the toolbar row under the intro text, followed by the count "2 destinations" (`app-navigation` "The toolbar row of a list page"), not in the tab bar and not on the intro's row. It is not shown when `jobs.webhooks.available` is false.
- **AND** - **The ⋯** with "Send test", "Rename", "Change URL", "Rotate secret" and "Delete". The result of Send test follows `alerts-screens` "The result of a row's action", with the per-channel words of `alerts-screens` "The words of the job screens".
- **AND** - **Add webhook** opens `Dialog` `type=webhook`, titled "Add webhook". Its fields:
  - Name, with the hint "Editors see this name when they pick where an alert goes."
  - URL, with the hint "HTTPS only, on an allowed host: <hosts>. The URL is stored encrypted and is never shown again."
  - The footer "Cancel" and "Add webhook".
- **Change URL** uses the same dialog titled "Change URL", without the old URL; the secret stays.
- **Rename** opens a `Dialog` `type=confirm` titled "Rename webhook" with the field "Name" (the current name), "Cancel" and "Save", which sends `PATCH { name }`.

### Requirement: The Webhooks secret dialog

After Add webhook or Rotate secret the `webhook-secret` dialog SHALL show the signing secret once and SHALL NOT show it again.

#### Scenario: Rotate secret

- **WHEN** an admin rotates the secret of "Ops channel" and the answer's `previousSecretUntil` is 14:20 local time tomorrow
- **THEN** the secret dialog is titled "New signing secret" and holds "The old secret keeps working until 14:20, so you have time to update your receiver."

#### Scenario: The words of the secret dialog

- **WHEN** an admin adds a webhook or rotates its secret
- **THEN** - **After Add webhook**, `Dialog` `type=webhook-secret` titled "Webhook added" SHALL show:
  - "Copy the signing secret now. You won’t see it again. Your receiver uses it to check the X-Paneloom-Signature header of every request."
  - the secret in `code` with "Copy";
  - the line "<name> · <host>";
  - "Done".
- **After Rotate secret**, the same dialog SHALL be titled "New signing secret" and SHALL add the line "The old secret keeps working until <time>, so you have time to update your receiver.", where `<time>` is `previousSecretUntil` as local "HH:MM" ("14:20").

### Requirement: Deleting a webhook

Delete SHALL send no `DELETE` while the webhook is in use by an alert or a report, and SHALL open the "is in use" dialog with the names of the jobs instead.

#### Scenario: Delete one not in use

- **WHEN** an admin chooses Delete on "Ops channel" on `hooks.example.test`, which reads "Not used"
- **THEN** an alert dialog "Delete “Ops channel”?" opens with "Paneloom stops sending to hooks.example.test. This can’t be undone.", Cancel has focus, and only "Delete webhook" sends `DELETE`

#### Scenario: Delete one in use

- **GIVEN** "Ops channel" is used by the alert "Orders today below 100" and the report "Monday KPIs", and its row reads "1 alert, 1 report"
- **WHEN** the admin chooses Delete
- **THEN** the dialog "“Ops channel” is in use" opens with "Remove it from these alerts and reports first: Orders today below 100, Monday KPIs." (each name in `strong`), its only button is Close, which has focus, and no `DELETE` was sent

#### Scenario: The words of the delete dialogs

- **WHEN** an admin presses Delete
- **THEN** - **Delete.** When the row's `usedBy` is `{ alerts: 0, reports: 0 }`, Delete opens a `danger` dialog titled "Delete “<name>”?" with the body "Paneloom stops sending to <host>. This can’t be undone." (the host with its port when it is not 443), "Cancel" with focus, and the button "Delete webhook", which sends `DELETE`. When `usedBy` counts any job, Delete SHALL open the "is in use" variant straight away and send no `DELETE`: a `danger` dialog titled "“<name>” is in use" with the body "Remove it from these alerts and reports first: <names>." and only "Close", which has focus. `<names>` are the names of the alerts and then the reports that use the destination, each in `strong`, joined by ", ", read from `GET /alerts` and `GET /reports` (an admin sees every job). A `DELETE` refused with `409` `webhook_in_use` SHALL turn the dialog into the same variant, with the names of the refusal's `jobs`. The variant deletes nothing, so it has no "This can’t be undone." and no danger button.

### Requirement: Webhook refusals

A refused Add webhook, Change URL or Rename SHALL show its reason under the field it belongs to, or as a `Notice` for `webhooks_limit`.

#### Scenario: A refused URL

- **GIVEN** `WEBHOOK_ALLOWED_HOSTS=hooks.example.test,ops.example.test:8443`
- **WHEN** an admin adds a URL on a host that is not allowed
- **THEN** the answer `422` `webhook_blocked` `host_not_allowed` is shown under URL as "Only these hosts are allowed on this server: hooks.example.test, ops.example.test:8443." and the dialog stays open

#### Scenario: Rename to a taken name

- **WHEN** an admin renames a destination to the name of another one
- **THEN** the "Rename webhook" dialog stays open with "A webhook with this name already exists." under Name

#### Scenario: A test to a blocked address

- **GIVEN** the host of "Ops channel" resolves to a private address
- **WHEN** an admin chooses Send test on its row
- **THEN** the Notice error reads "Ops channel: test not sent." over "Ops channel — Blocked: This address points to a private or blocked network."

#### Scenario: A message that is too large

- **WHEN** a Send test result has `blocked` · `body_too_large` for "Ops channel"
- **THEN** its line reads "Ops channel — Blocked: The message is too large to send to this webhook."

#### Scenario: The refusal texts

- **WHEN** a `422` `webhook_blocked` comes back
- **THEN** - **Refusals.**
- **AND**   - A `422` `webhook_blocked` SHALL be shown under URL by its `reason`:
- **AND** the text under URL is by its `reason`:

| `reason` | Text |
| --- | --- |
| `too_long` | This URL is too long. |
| `invalid` | This isn't a valid URL. |
| `scheme` | Use a URL that starts with https://. |
| `userinfo` | Remove the user name and password from the URL. Paneloom signs every request instead. |
| `query` | Remove the part after “?”. Keep tokens in your receiver's settings, not in the URL. |
| `host_is_ip` | Use a host name, not an IP address. |
| `host_not_allowed` | Only these hosts are allowed on this server: <hosts>. |
| `port_not_allowed` | This port isn't allowed on this server. Allowed: <hosts>. |
| `address_blocked` | This address points to a private or blocked network. |
| `body_too_large` | The message is too large to send to this webhook. |
- **AND** `<hosts>` is `jobs.webhooks.allowedHosts` joined by ", ". The URL check of Add webhook and Change URL never answers `address_blocked` or `body_too_large`; a send does (the host resolved to a blocked address, or the request body is over the limit), so those two texts show in the lines of a Send test result (`alerts-screens` "The words of the job screens"). A reason not in the table SHALL use the text of `host_not_allowed`.
  - `422` `channel_unavailable` (webhooks off) is shown under URL as the admin's webhooks-off text below.
  - `409` `webhook_name_taken` goes under Name, in Add webhook and in Rename: "A webhook with this name already exists."
  - `409` `webhooks_limit` is a `Notice` error: "This server already has 20 webhooks, the most it allows. Delete one to add another."

### Requirement: Webhooks off

When `jobs.webhooks.available` is false the tab SHALL show an info `Notice` after the line and SHALL show no "Add webhook" and no toolbar row.

#### Scenario: Webhooks are off

- **GIVEN** `WEBHOOK_ALLOWED_HOSTS` is empty
- **WHEN** an admin and then an editor open `#/settings/webhooks`
- **THEN** the admin sees the info Notice "Webhooks are off on this server" with "To turn them on, set WEBHOOK_ALLOWED_HOSTS on the server and restart it." and the editor the same title with "Ask an admin to turn them on.", neither names allowed hosts, and there is no "Add webhook" for the admin

#### Scenario: The words when webhooks are off

- **WHEN** webhooks are off on the server
- **THEN** When `jobs.webhooks.available` is false, the line SHALL end after "Each request is signed with the destination's secret." and an info `Notice` SHALL follow it with the title "Webhooks are off on this server" and the body "To turn them on, set WEBHOOK_ALLOWED_HOSTS on the server and restart it." for an `admin`, and "Ask an admin to turn them on." for an `editor`; there is then no "Add webhook" and no toolbar row (`app-navigation` "The toolbar row of a list page"), and the Add webhook dialog is never opened with an empty host list (its URL hint never reads "on an allowed host: .").

### Requirement: An empty Webhooks list

When `jobs.webhooks.available` is true and the list is empty, the table SHALL be replaced by an `EmptyState` with the one action for an `admin`, and there SHALL be no toolbar row.

#### Scenario: No webhooks yet

- **GIVEN** `WEBHOOK_ALLOWED_HOSTS=hooks.example.test` and no destination
- **WHEN** an admin opens `#/settings/webhooks`
- **THEN** an `EmptyState` without illustration shows "No webhooks yet" with "Alerts and reports can post to a webhook. Only these hosts are allowed on this server: hooks.example.test.", the primary "+ Add webhook" is in it once, and there is no toolbar row; an editor sees the same without the button

#### Scenario: The empty state words

- **WHEN** the list is empty
- **THEN** When `jobs.webhooks.available` is true and the list is empty, the table SHALL be replaced by an `EmptyState` with no illustration, the heading "No webhooks yet", the description "Alerts and reports can post to a webhook. Only these hosts are allowed on this server: <hosts>." and, for an `admin`, the primary button "+ Add webhook" (an `editor` sees no button). With the empty state shown the action is in it only and there is no toolbar row.

### Requirement: The sign-out switch

In `oidc` mode an admin SHALL see in Settings -> General a `SettingsRow` with `control=switch` labelled "Sign out at <provider> too" (`providerName`), help "Signing out of Paneloom also signs you out at your identity provider.", saving at once as the privacy switches do. When `rpLogoutAvailable` is false it SHALL also show "Your provider does not support this. Signing out ends the Paneloom session only." Others and token mode SHALL NOT see the row.

#### Scenario: Admin, supported

- **WHEN** an admin opens General with `rpLogoutAvailable` true
- **THEN** the switch shows off, and turning it on calls `PUT /api/v1/settings` with `rpLogout: true`

#### Scenario: Not supported

- **WHEN** `rpLogoutAvailable` is false
- **THEN** the note shows under the row

#### Scenario: An editor

- **WHEN** an editor opens General
- **THEN** there is no such row

### Requirement: Words without a target

When `model.target` is absent (a viewer or editor), the intro line of "What goes to the model" SHALL be "<model name> by <provider>, a remote service. Everything marked Sent goes there." for a remote model and "<model name> through <provider>, on this server. Everything marked Sent stays on this server." for a local one, without "at <target>". The consent dialog is for an admin, who has the target.

#### Scenario: Viewer, remote model

- **GIVEN** `location` `remote`, `provider` `anthropic`, `model` `claude-sonnet-5-5` and no `target`
- **WHEN** the Data & privacy tab opens
- **THEN** the intro reads "Claude Sonnet 5.5 by Anthropic, a remote service. Everything marked Sent goes there."

### Requirement: The webhooks line while off

With webhooks off, the line of the Webhooks tab SHALL start "Alerts and reports can post to webhook addresses.", in place of "these addresses".

#### Scenario: Off

- **WHEN** `jobs.webhooks.available` is false
- **THEN** the line says "webhook addresses"
