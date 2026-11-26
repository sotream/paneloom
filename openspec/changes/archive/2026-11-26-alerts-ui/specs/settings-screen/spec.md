## ADDED Requirements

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
