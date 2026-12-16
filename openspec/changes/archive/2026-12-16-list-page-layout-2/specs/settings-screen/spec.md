## REMOVED Requirements

### Requirement: The Webhooks tab

**Reason**: Its scenario names no longer describe it after #1081; it is restated in parts that are each short, with the same words.

**Migration**: "The Webhooks tab and its toolbar row" and the six requirements after it.

## ADDED Requirements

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

