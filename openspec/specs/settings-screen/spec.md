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

This requirement extends `app-navigation` "Settings tabs". Settings SHALL have a fourth tab, "Webhooks" (`#/settings/webhooks`), after Access tokens, for `editor` and `admin`. The tab SHALL hold the section heading "Webhooks" and the line "Alerts and reports can post to these addresses. Each request is signed with the destination's secret. Only these hosts are allowed on this server: <hosts>." (`jobs.webhooks.allowedHosts` joined by ", "). Below it is a table of `WebhookRow`s from `GET /webhooks`, sorted by name, with these columns:

- **Destination**: the name, and the host, with the port when it is not 443. Never the path or the URL.
- **Used by**: "<n> alerts, <m> reports", with "alert" and "report" in the singular for 1 and a zero part left out ("2 alerts, 1 report", "1 alert"), or "Not used". The counts come from `usedBy`.
- **Secret**: "Created <date>", "Rotated <date>", or, while `previousSecretUntil` is in the future, "Rotated today · old secret valid until <time>".

For an `admin` only:

- **The page action "Add webhook"** (secondary, plus icon).
- **The ⋯** with "Send test", "Rename", "Change URL", "Rotate secret" and "Delete".
- **Add webhook** opens `Dialog` `type=webhook`, titled "Add webhook". Its fields:
  - Name, with the hint "Editors see this name when they pick where an alert goes."
  - URL, with the hint "HTTPS only, on an allowed host: <hosts>. The URL is stored encrypted and is never shown again."
  - The footer "Cancel" and "Add webhook".
- **Change URL** uses the same dialog titled "Change URL", without the old URL; the secret stays.
- **After Add webhook**, `Dialog` `type=webhook-secret` titled "Webhook added" SHALL show:
  - "Copy the signing secret now. You won’t see it again. Your receiver uses it to check the X-Paneloom-Signature header of every request."
  - the secret in `code` with "Copy";
  - the line "<name> · <host>";
  - "Done".
- **After Rotate secret**, the same dialog SHALL add the line "The old secret keeps working until <time tomorrow>." (from `previousSecretUntil`).
- **Refusals.** A `422` `webhook_blocked` SHALL be shown under URL by its `reason`. `422` `channel_unavailable` (webhooks off) is shown the same way. `409` `webhook_name_taken` goes under Name. `409` `webhooks_limit` is a `Notice` error. A delete refused with `409` `webhook_in_use` SHALL name the jobs of its `jobs` list.

An `editor` SHALL see the list without "Add webhook" and without ⋯. A `viewer` SHALL NOT see the tab. When `jobs.webhooks.available` is false, the line SHALL say that webhooks are off on this server; its text waits for the designer.

#### Scenario: An admin adds a destination

- **WHEN** an admin adds "Ops channel" with `https://hooks.example.test/in/ops`
- **THEN** `POST /webhooks` is sent, the "Webhook added" dialog shows the secret once and cannot be closed by Esc, and after Done the row reads "Ops channel" over "hooks.example.test", "Not used", "Created <today>"

#### Scenario: An editor

- **WHEN** an editor opens `#/settings/webhooks`
- **THEN** the rows are listed with Used by and Secret, there is no Add webhook and no ⋯, and no URL is anywhere on the page

#### Scenario: A refused URL

- **WHEN** an admin adds a URL on a host that is not allowed
- **THEN** the answer `422` `webhook_blocked` `host_not_allowed` is shown under URL and the dialog stays open
