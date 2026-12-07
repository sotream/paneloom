## MODIFIED Requirements

### Requirement: The danger dialog

A `danger` dialog SHALL be for something that deletes or revokes. Its title SHALL name the action and the thing in curly quotes, "Delete “<name>”?" or "Revoke “<name>”?" (U+201C and U+201D around the name as the person wrote it, never straight quotes). Its body SHALL be one paragraph in `body` text (13/20, `text-muted`) in which the name of what goes, when the body names it, is in `body-strong` (Medium 13/20) and `text-default`, set in a `strong` element, and SHALL end with the sentence "This can’t be undone." (U+2019). Its main button SHALL be the `danger` `Button` and SHALL say what happens ("Delete dashboard", "Revoke token", "Delete source and 2 dashboards"). The paragraph SHALL be what `aria-describedby` names. Focus starts on Cancel.

- A dashboard: title "Delete “<title>”?", body "The dashboard and its version history will be deleted. This can’t be undone." (no name in it, so no `strong`), button "Delete dashboard". When the dashboard has alerts or reports (`jobs-api`, "Job counts for the delete dialogs"), the first sentence SHALL name them after the version history: "The dashboard, its version history, 2 alerts and 1 report will be deleted." ("… its version history and 2 alerts will be deleted." or "… its version history and 1 report will be deleted." when only one kind exists; "1 alert", "2 alerts", "1 report", "2 reports"; a count of zero is left out). The app SHALL start reading the counts when the ⋯ menu that holds Delete dashboard opens (a card on the Dashboards page, the dashboard page), and after the click on Delete dashboard the dialog SHALL wait for them at most 500 ms. Once the dialog is shown its text SHALL NOT change: counts that arrive after it opened are dropped. With no alerts or reports, or when the read failed or had not arrived in 500 ms, the body is the sentence above unchanged.
- An API token: title "Revoke “<name>”?", body "Apps and scripts using **<name>** will lose access immediately. This can’t be undone.", button "Revoke token".
- A source: see `source-delete-cascade`.

#### Scenario: A dashboard

- **WHEN** the person opens the delete dialog of the dashboard "Q3 sales"
- **THEN** it is an alert dialog named "Delete “Q3 sales”?", the paragraph reads "The dashboard and its version history will be deleted. This can’t be undone.", the footer holds "Cancel" then the `danger` button "Delete dashboard", and Cancel has focus

#### Scenario: A dashboard with alerts and a report

- **WHEN** the dashboard has 2 alerts and 1 report and the person opens its delete dialog
- **THEN** the paragraph reads "The dashboard, its version history, 2 alerts and 1 report will be deleted. This can’t be undone."

#### Scenario: A dashboard with one alert

- **WHEN** the dashboard has 1 alert and no report
- **THEN** the paragraph reads "The dashboard, its version history and 1 alert will be deleted. This can’t be undone."

#### Scenario: The counts cannot be loaded

- **WHEN** the count request fails, or has not answered 500 ms after the click on Delete dashboard
- **THEN** the dialog opens with the paragraph "The dashboard and its version history will be deleted. This can’t be undone." and the delete works as before

#### Scenario: Counts arrive late

- **WHEN** the dialog opened at 500 ms with today’s text and the counts arrive a moment later
- **THEN** the paragraph does not change

#### Scenario: A token

- **WHEN** the person presses "Revoke nightly"
- **THEN** an alert dialog "Revoke “nightly”?" opens with "Apps and scripts using nightly will lose access immediately. This can’t be undone.", "Cancel" then the `danger` button "Revoke token", and Cancel has focus

#### Scenario: Curly quotes

- **WHEN** a name is `5" screens`
- **THEN** the title is `Delete “5" screens”?` and the name in a body that has one (the token's) is unchanged
