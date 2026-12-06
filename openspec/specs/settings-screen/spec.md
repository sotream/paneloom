# settings-screen Specification

## Purpose
TBD - created by archiving change add-app-frontend. Update Purpose after archive.

## Requirements

### Requirement: Where data goes

`#/settings` SHALL load `GET /api/v1/settings` and show the heading "Settings" and a section "Where your data goes" that states, from the answer: "Location: This machine (<target>)" for `local` or "Location: A remote service (<target>)" for `remote`; and one line per category: "Your request text: sent", "Table and column names: sent", "Sample values: sent" or "Sample values: not sent". When `location` is `remote` and `allowRemote` is false it SHALL show `role="alert"` "This server is set to use a remote model, which is not allowed. Set MODEL_ALLOW_REMOTE on the server to allow it." When `location` is `remote` and `allowRemote` is true it SHALL show a notice "Your request and schema are sent to <target>." Result rows of your data are never sent: the section SHALL say "Query results are never sent to the model." A failed load shows `role="alert"` "The settings could not be loaded." and "Try again".

#### Scenario: Local

- **GIVEN** `SET`
- **THEN** "Location: This machine (127.0.0.1:11434)", "Your request text: sent", "Table and column names: sent", "Sample values: not sent" and "Query results are never sent to the model." are shown, with no alert

#### Scenario: Remote, not allowed

- **GIVEN** `model.location` `remote`, `allowRemote` false
- **THEN** the alert about `MODEL_ALLOW_REMOTE` is shown and the location line says "A remote service"

#### Scenario: Remote, allowed

- **GIVEN** `allowRemote` true
- **THEN** the notice "Your request and schema are sent to <target>." is shown and no alert

### Requirement: Sample values and hidden columns

For an admin the screen SHALL have a switch "Send sample values to the model" (on from `includeSamples`), with the help "Up to 5 example values per column help the model, and they leave this machine if the model is remote." that applies at once (see "Settings that apply at once are switches" in `form-components`), and a textarea "Columns to hide" (one entry per line, from `redactColumns`; help "A column name hides it everywhere. Use table.column for one table. Hidden columns never send sample values.") in a form with a button "Save hidden columns". Toggling the switch SHALL call `PUT /api/v1/settings` with `{ includeSamples, redactColumns, categoryValues }` (the new value of the switch, the saved other values), show `role="status"` "Settings saved." and update the "Where your data goes" lines from the answer; on failure the switch goes back and `role="alert"` says "The setting was not saved. It is unchanged. Try again." (a `400`: "Some settings are not valid."). Saving the textarea SHALL call the same route with the saved switch values and `redactColumns` (lines trimmed, empty lines dropped, at most 100, each 1 to 128 characters; otherwise the field shows "Use up to 100 lines of 1 to 128 characters.", takes focus and no call is made) and show `role="status"` "Settings saved." and update the "Where your data goes" lines from the answer. A `400` shows `role="alert"` "Some settings are not valid." and others the generic message; the form keeps its values.

#### Scenario: Toggle

- **GIVEN** `includeSamples` is false and `redactColumns` is `["email"]`
- **WHEN** the admin turns the switch on
- **THEN** the call body is `{ includeSamples: true, redactColumns: ["email"], categoryValues: <saved> }`, "Settings saved." shows, and the line reads "Sample values: sent" after the answer says so

#### Scenario: Save hidden columns

- **WHEN** the admin types `email` and `leads.name` on two lines and presses "Save hidden columns"
- **THEN** the call body is `{ includeSamples: <saved>, redactColumns: ["email", "leads.name"], categoryValues: <saved> }` and "Settings saved." shows

#### Scenario: Validation

- **WHEN** a line of 129 characters is typed and "Save hidden columns" is pressed
- **THEN** the message "Use up to 100 lines of 1 to 128 characters." shows, focus is on the textarea and no `PUT` was made

#### Scenario: Failure keeps the form

- **GIVEN** the `PUT` of "Save hidden columns" answers `400`
- **THEN** the alert "Some settings are not valid." shows and the entered values stay

### Requirement: Turning a privacy switch on with a remote model asks first

Source: the owner's decision of 2026-11-16 for the privacy switches. Turning "Send sample values to the model" or "Send category values" OFF SHALL apply at once, with no dialog. Turning one ON while the configured model is local (`model.location` is `local`) SHALL also apply at once. Turning one ON while the configured model is remote (`model.location` is `remote`) SHALL first open an alert dialog and SHALL NOT call `PUT /api/v1/settings` until it is confirmed. The dialog SHALL be titled "Send sample values to <target>?" or "Send category values to <target>?" (`<target>` is `model.target`), SHALL say "Sample values will be sent to <target>." or "Category values will be sent to <target>." (plain sentences, the target as the settings screen already shows it), and SHALL have the buttons "Turn on" and "Cancel", with focus starting on Cancel. Cancel, Escape and a click on the scrim SHALL close it, leave the switch off (it never showed on) and send nothing. "Turn on" SHALL close the dialog, show the switch on at once and save as for any switch; if the save fails the switch SHALL go back to off and the alert of the failure SHALL show. Focus SHALL return to the switch when the dialog closes. While the dialog is open or a save is in flight a second toggle SHALL be ignored.

#### Scenario: Off applies at once

- **GIVEN** `includeSamples` is true and the model is remote
- **WHEN** the admin turns "Send sample values to the model" off
- **THEN** no dialog opens, the call is `PUT /api/v1/settings` with `includeSamples: false` and the saved other values, and "Settings saved." shows

#### Scenario: On with a local model

- **GIVEN** `includeSamples` is false and `model.location` is `local`
- **WHEN** the admin turns the switch on
- **THEN** no dialog opens and the call is made at once with `includeSamples: true`

#### Scenario: On with a remote model, confirmed

- **GIVEN** `includeSamples` is false, `model.location` is `remote` and `model.target` is "api.example.test"
- **WHEN** the admin turns the switch on
- **THEN** an alert dialog "Send sample values to api.example.test?" opens with "Sample values will be sent to api.example.test.", focus on "Cancel", and no request has been made
- **AND WHEN** the admin presses "Turn on"
- **THEN** the dialog closes, the switch is on, the call is made with `includeSamples: true`, "Settings saved." shows and focus is on the switch

#### Scenario: On with a remote model, cancelled

- **GIVEN** the same dialog is open
- **WHEN** the admin presses "Cancel" or Escape
- **THEN** the dialog closes, the switch is still off, no request was made and focus is on the switch

#### Scenario: Category values

- **GIVEN** `categoryValues` is false and the model is remote
- **WHEN** the admin turns "Send category values" on
- **THEN** the dialog says "Category values will be sent to <target>." and the rest is as for sample values

#### Scenario: A failed save after confirming

- **GIVEN** the dialog was confirmed and the `PUT` fails
- **THEN** the switch goes back to off, the alert "The setting was not saved. It is unchanged. Try again." shows and the saved settings are unchanged

### Requirement: The General tab

Settings -> General SHALL show the theme as a `SegmentedControl` labelled "Theme" with the options System, Light and Dark (a choice kept in this browser only, with the help line "System follows your device. The choice is kept in this browser only."), and a section "Model" that names the model that builds dashboards from what `GET /api/v1/settings` reports, as `<model name> · <provider>`: a model id of the form `claude-<family>-<major>-<minor>` is shown as "Claude <Family> <major>.<minor>" and a provider id with its usual name (`anthropic` is "Anthropic"), so `anthropic` and `claude-sonnet-5-5` read "Claude Sonnet 5.5 · Anthropic"; any other id is shown as the server gives it (`llama3.1:8b · Ollama`). The section SHALL link to the Data & privacy tab. Nothing in the name is fixed in the app: it follows the server.

#### Scenario: Theme

- **WHEN** the person selects Dark in the control
- **THEN** the theme is dark and "dark" is stored; selecting System clears the stored choice

#### Scenario: The model

- **GIVEN** the settings answer has `provider` `anthropic` and `model` `claude-sonnet-5-5`
- **THEN** the Model section reads "Claude Sonnet 5.5 · Anthropic" and holds a link to "Data & privacy"

### Requirement: Data & privacy for a non-admin

Settings -> Data & privacy SHALL show an `editor` or a `viewer` only the section "Where your data goes" of "Where data goes", with its lines and notices from `GET /api/v1/settings`. It SHALL NOT show the hidden columns, the privacy switches, the "Columns to hide" textarea or any other section. The admin's screen ("Sample values and hidden columns") is unchanged.

#### Scenario: A viewer

- **GIVEN** a `viewer` session and a settings answer without `redactColumns`
- **WHEN** `go("#/settings/data-privacy")`
- **THEN** the only section heading is "Where your data goes", "Sample values: not sent" and "Category values: sent" show, and there is no text "Hidden columns", no switch, no textarea and no "Save hidden columns"

#### Scenario: An editor

- **GIVEN** an `editor` session
- **THEN** the screen is as for a viewer

#### Scenario: An admin

- **GIVEN** an `admin` session and `redactColumns` `["email", "leads.name"]`
- **THEN** the two switches show and "Columns to hide" holds `email` and `leads.name` on two lines

### Requirement: The Webhooks tab

This requirement extends `app-navigation` "Settings tabs". Settings SHALL have a fourth tab, "Webhooks" (`#/settings/webhooks`), after Access tokens, for `editor` and `admin`. The tab SHALL hold the section heading "Webhooks", visually hidden (`pl-sr`) but kept in the DOM with `tabIndex={-1}` so it can take focus, which names the region for screen readers (after a tab switch focus stays on the tab, as on the other Settings tabs), and the line "Alerts and reports can post to these addresses. Each request is signed with the destination's secret. Only these hosts are allowed on this server: <hosts>." (`jobs.webhooks.allowedHosts` joined by ", "), which stays visible as the first thing on the tab, as a block above the table, with no button on its row. Below it is a table of `WebhookRow`s from `GET /webhooks`, sorted by name, with these columns:

- **Destination**: the name, and the host, with the port when it is not 443. Never the path or the URL.
- **Used by**: "<n> alerts, <m> reports", with "alert" and "report" in the singular for 1 and a zero part left out ("2 alerts, 1 report", "1 alert"), or "Not used". The counts come from `usedBy`.
- **Secret**: "Created <date>", "Rotated <date>", or, while `previousSecretUntil` is in the future, "Rotated today · old secret valid until <time>".

For an `admin` only:

- **The tab's action "Add webhook"** (secondary `m`, `plus` icon), at the right of the tab bar (`app-navigation` "The tab bar"), not on the intro's row. It is not shown when `jobs.webhooks.available` is false.
- **The ⋯** with "Send test", "Rename", "Change URL", "Rotate secret" and "Delete". The result of Send test follows `alerts-screens` "The result of a row's action", with the per-channel words of `alerts-screens` "The words of the job screens".
- **Add webhook** opens `Dialog` `type=webhook`, titled "Add webhook". Its fields:
  - Name, with the hint "Editors see this name when they pick where an alert goes."
  - URL, with the hint "HTTPS only, on an allowed host: <hosts>. The URL is stored encrypted and is never shown again."
  - The footer "Cancel" and "Add webhook".
- **Change URL** uses the same dialog titled "Change URL", without the old URL; the secret stays.
- **Rename** opens a `Dialog` `type=confirm` titled "Rename webhook" with the field "Name" (the current name), "Cancel" and "Save", which sends `PATCH { name }`.
- **After Add webhook**, `Dialog` `type=webhook-secret` titled "Webhook added" SHALL show:
  - "Copy the signing secret now. You won’t see it again. Your receiver uses it to check the X-Paneloom-Signature header of every request."
  - the secret in `code` with "Copy";
  - the line "<name> · <host>";
  - "Done".
- **After Rotate secret**, the same dialog SHALL be titled "New signing secret" and SHALL add the line "The old secret keeps working until <time>, so you have time to update your receiver.", where `<time>` is `previousSecretUntil` as local "HH:MM" ("14:20").
- **Delete.** When the row's `usedBy` is `{ alerts: 0, reports: 0 }`, Delete opens a `danger` dialog titled "Delete “<name>”?" with the body "Paneloom stops sending to <host>. This can’t be undone." (the host with its port when it is not 443), "Cancel" with focus, and the button "Delete webhook", which sends `DELETE`. When `usedBy` counts any job, Delete SHALL open the "is in use" variant straight away and send no `DELETE`: a `danger` dialog titled "“<name>” is in use" with the body "Remove it from these alerts and reports first: <names>." and only "Close", which has focus. `<names>` are the names of the alerts and then the reports that use the destination, each in `strong`, joined by ", ", read from `GET /alerts` and `GET /reports` (an admin sees every job). A `DELETE` refused with `409` `webhook_in_use` SHALL turn the dialog into the same variant, with the names of the refusal's `jobs`. The variant deletes nothing, so it has no "This can’t be undone." and no danger button.
- **Refusals.**
  - A `422` `webhook_blocked` SHALL be shown under URL by its `reason`:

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

    `<hosts>` is `jobs.webhooks.allowedHosts` joined by ", ". The URL check of Add webhook and Change URL never answers `address_blocked` or `body_too_large`; a send does (the host resolved to a blocked address, or the request body is over the limit), so those two texts show in the lines of a Send test result (`alerts-screens` "The words of the job screens"). A reason not in the table SHALL use the text of `host_not_allowed`.
  - `422` `channel_unavailable` (webhooks off) is shown under URL as the admin's webhooks-off text below.
  - `409` `webhook_name_taken` goes under Name, in Add webhook and in Rename: "A webhook with this name already exists."
  - `409` `webhooks_limit` is a `Notice` error: "This server already has 20 webhooks, the most it allows. Delete one to add another."

An `editor` SHALL see the list with no action in the tab bar and without ⋯. A `viewer` SHALL NOT see the tab. When `jobs.webhooks.available` is false, the line SHALL end after "Each request is signed with the destination's secret." and a `Notice` info SHALL follow it: "Webhooks are off on this server. To turn them on, set WEBHOOK_ALLOWED_HOSTS." for an `admin`, "Webhooks are off on this server. Ask an admin to turn them on." for an `editor`.

#### Scenario: The action is in the tab bar

- **WHEN** an admin opens `#/settings/webhooks` with webhooks on
- **THEN** "Add webhook" is at the right edge of the tab bar, the intro line is above the table with no button on its row, and there is no toolbar row

#### Scenario: An admin adds a destination

- **WHEN** an admin adds "Ops channel" with `https://hooks.example.test/in/ops`
- **THEN** `POST /webhooks` is sent, the "Webhook added" dialog shows the secret once and cannot be closed by Esc, and after Done the row reads "Ops channel" over "hooks.example.test", "Not used", "Created <today>"

#### Scenario: An editor

- **WHEN** an editor opens `#/settings/webhooks`
- **THEN** the rows are listed with Used by and Secret, the tab bar has no action, there is no Add webhook and no ⋯, and no URL is anywhere on the page

#### Scenario: A refused URL

- **GIVEN** `WEBHOOK_ALLOWED_HOSTS=hooks.example.test,ops.example.test:8443`
- **WHEN** an admin adds a URL on a host that is not allowed
- **THEN** the answer `422` `webhook_blocked` `host_not_allowed` is shown under URL as "Only these hosts are allowed on this server: hooks.example.test, ops.example.test:8443." and the dialog stays open

#### Scenario: Rotate secret

- **WHEN** an admin rotates the secret of "Ops channel" and the answer's `previousSecretUntil` is 14:20 local time tomorrow
- **THEN** the secret dialog is titled "New signing secret" and holds "The old secret keeps working until 14:20, so you have time to update your receiver."

#### Scenario: Rename to a taken name

- **WHEN** an admin renames a destination to the name of another one
- **THEN** the "Rename webhook" dialog stays open with "A webhook with this name already exists." under Name

#### Scenario: Delete one not in use

- **WHEN** an admin chooses Delete on "Ops channel" on `hooks.example.test`, which reads "Not used"
- **THEN** an alert dialog "Delete “Ops channel”?" opens with "Paneloom stops sending to hooks.example.test. This can’t be undone.", Cancel has focus, and only "Delete webhook" sends `DELETE`

#### Scenario: Delete one in use

- **GIVEN** "Ops channel" is used by the alert "Orders today below 100" and the report "Monday KPIs", and its row reads "1 alert, 1 report"
- **WHEN** the admin chooses Delete
- **THEN** the dialog "“Ops channel” is in use" opens with "Remove it from these alerts and reports first: Orders today below 100, Monday KPIs." (each name in `strong`), its only button is Close, which has focus, and no `DELETE` was sent

#### Scenario: Webhooks are off

- **GIVEN** `WEBHOOK_ALLOWED_HOSTS` is empty
- **WHEN** an admin and then an editor open `#/settings/webhooks`
- **THEN** the admin sees the Notice info "Webhooks are off on this server. To turn them on, set WEBHOOK_ALLOWED_HOSTS." and the editor "Webhooks are off on this server. Ask an admin to turn them on.", neither line names allowed hosts, and the tab bar shows no "Add webhook" for the admin

#### Scenario: A test to a blocked address

- **GIVEN** the host of "Ops channel" resolves to a private address
- **WHEN** an admin chooses Send test on its row
- **THEN** the Notice error reads "Ops channel: test not sent." over "Ops channel — Blocked: This address points to a private or blocked network."

#### Scenario: A message that is too large

- **WHEN** a Send test result has `blocked` · `body_too_large` for "Ops channel"
- **THEN** its line reads "Ops channel — Blocked: The message is too large to send to this webhook."

#### Scenario: The heading is not drawn twice

- **WHEN** the Webhooks tab opens
- **THEN** the heading "Webhooks" is in the DOM and can take focus (focus stays on the tab after the switch), it is visually hidden, the region is named "Webhooks" for a screen reader, and the description line under it is visible
