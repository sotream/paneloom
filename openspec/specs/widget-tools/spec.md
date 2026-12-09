# widget-tools Specification

## Purpose
TBD - created by archiving change add-app-frontend. Update Purpose after archive.

## Requirements

### Requirement: Query view

Each widget header SHALL have a button "Show query" (accessible name "Show query for <title>"; the icon-only button's tooltip and any visible text stay "Show query"; `aria-expanded`), disabled while the widget has no successful run. Opening it SHALL show a `region` named "Query of <title>" with the SQL of the last successful run in a `pre` (as text), the parameters as a list "$1: <value>" in order (the text "No parameters." when none), a button "Copy SQL" that writes the SQL to `navigator.clipboard` and shows `role="status"` "Copied.", and the line "This query is read-only: it runs on a read-only connection." Nothing else from the answer (rows, columns) appears in the region.

#### Scenario: Show the query

- **GIVEN** `leads-total` ran with `sql` `SELECT count(*) AS lead_count FROM crm.leads` and `params` `[]`
- **WHEN** the user presses "Show query for Leads"
- **THEN** the region "Query of Leads" holds that SQL and "No parameters.", and `aria-expanded` is `true`

#### Scenario: Parameters

- **GIVEN** `params` `["2026-01-01", 20]`
- **THEN** the region lists `$1: 2026-01-01` and `$2: 20`

#### Scenario: Copy

- **WHEN** the user presses "Copy SQL"
- **THEN** `navigator.clipboard.writeText` was called with the SQL and "Copied." is shown

#### Scenario: Not before a run

- **GIVEN** a widget whose run failed
- **THEN** its "Show query" button is disabled

#### Scenario: SQL is text

- **GIVEN** `sql` `SELECT '<b>x</b>'`
- **THEN** the DOM has no `b` element from it

### Requirement: Point edit

Each widget header SHALL have a button "Edit with AI" (accessible name "Edit <title> with AI") that opens an inline form in that widget: a textarea "What should change?" (1 to 1000 characters, the form shows the count), the buttons "Apply" (disabled while empty or busy) and "Cancel", and the text "Only this widget changes." Applying SHALL call `POST /api/v1/dashboards/<id>/widgets/<widgetId>/edit` with `{ instruction }` (plus `priorClarifications` after a clarification), show `role="status"` "Applying the change..." with "Cancel" (aborting the call), and on `status` `"ok"` replace the canvas dashboard with the returned one, run again only the widgets whose definition changed (the edited one; others keep their results), close the form, and show `role="status"` "Widget updated." together with the button "Undo last change" in the canvas toolbar. On `"clarification"` the form shows the question and option buttons like the build screen (`priorClarifications` raised, request text built the same way with the instruction). On `"failed"` the form shows `role="alert"` "The change could not be applied. The widget is unchanged." with the instruction kept; no other widget changes. `404 widget_not_found` and `dashboard_not_found` show "That widget no longer exists." and reload the dashboard. A model failure SHALL use the same sentences as the build screen for its code, then the sentence above.

#### Scenario: Edit

- **GIVEN** `EDIT({ status: "ok", widget: W0', version: 4, dashboard: D', trace })`
- **WHEN** the user presses "Edit Leads with AI", types "Rename it to Total leads" and presses "Apply"
- **THEN** the call body is `{ instruction: "Rename it to Total leads" }`, the section is now named "Total leads", "Widget updated." and "Undo last change" show, only `leads-total` was run again, and the other three widgets kept their results

#### Scenario: Failure leaves everything

- **GIVEN** `EDIT({ status: "failed", error: { code: "invalid_widget", message: "x" }, trace })`
- **THEN** the alert "The change could not be applied. The widget is unchanged." shows in the form, the instruction is kept, and the dashboard is as before

#### Scenario: Clarification

- **GIVEN** `EDIT({ status: "clarification", clarification: { question: "Which format?", options: ["Number", "Percent"] }, trace })`
- **WHEN** the user presses "Percent"
- **THEN** a second call carries `priorClarifications: 1` and an `instruction` ending with `Clarification: Which format? - Percent`

#### Scenario: Cancel

- **GIVEN** a call that never answers
- **WHEN** the user presses "Cancel"
- **THEN** the request was aborted and the form stays with the text

#### Scenario: Length

- **WHEN** 1001 characters are typed
- **THEN** the count shows `1001 / 1000`, the message "Use at most 1000 characters." shows, and "Apply" is disabled

### Requirement: Undo the last change

After a successful edit the canvas toolbar SHALL show "Undo last change". Pressing it SHALL call `POST /api/v1/dashboards/<id>/revert` with `{ toVersion: <the version before the edit> }` (here `3`), then replace the dashboard with the answer's `dashboard`, run again only the widgets that differ, show `role="status"` "Change undone." and remove the button. The button SHALL not be offered after a reload, after a new generation, after leaving the screen, or after a second edit replaces the memory (the new edit's before-version is then the one used). Failures show `role="alert"` "The change could not be undone." and keep the button.

#### Scenario: Undo

- **GIVEN** the edit above and `POST .../revert` answering `{ id: "d1", sourceId: "s1", title: "CRM overview", version: 5, updatedAt: "...", dashboard: D }`
- **WHEN** the user presses "Undo last change"
- **THEN** the call body is `{ toVersion: 3 }`, the section "Leads" is back, "Change undone." shows and the button is gone

#### Scenario: Second edit

- **GIVEN** two edits in a row (versions 4 and 5)
- **WHEN** the user presses "Undo last change"
- **THEN** the call body is `{ toVersion: 4 }`

#### Scenario: Not after leaving

- **WHEN** the user goes to Dashboards and back to `#/build/d1`
- **THEN** there is no "Undo last change"

#### Scenario: Undo fails

- **GIVEN** the revert answers `500`
- **THEN** the alert "The change could not be undone." shows and the button stays

### Requirement: Dashboards list

`#/dashboards` SHALL load `GET /api/v1/dashboards` and `GET /api/v1/sources`, and show the heading "Dashboards" and a list, newest first as returned: the title as a link "<title>" to `#/build/<id>`, the source name, "Updated <local date and time>" (from `updatedAt` with the injected clock's locale rules, English), and a button "Delete" named "Delete <title>" with the same confirm dialog as sources ("Delete <title>?", "This removes the dashboard and its history.") calling `DELETE /api/v1/dashboards/<id>` (`204` removes the item). With none: "No dashboards yet." and a link "Build one". A failed load: `role="alert"` "The dashboards could not be loaded." with "Try again".

#### Scenario: List

- **GIVEN** two dashboards
- **THEN** both titles are links to `#/build/<id>` with their source names and update times

#### Scenario: Delete

- **WHEN** the user presses "Delete CRM overview" then "Delete"
- **THEN** `DELETE /api/v1/dashboards/d1` was called and the item is gone

#### Scenario: Empty

- **GIVEN** an empty list
- **THEN** "No dashboards yet." and "Build one" are shown

### Requirement: Undo the last change with the restore rules

"Undo last change" SHALL keep calling `POST /api/v1/dashboards/<id>/revert` with `{ toVersion: <the version before the edit> }` and SHALL work under the rules of "Versions and revert" in `dashboards-api`: the edit is the current version and is not a `revert`, so Undo adds a `revert` version as before; a repeated request for the same version adds nothing and answers `200` with the current dashboard, and the toolbar shows "Change undone." and removes the button once.

#### Scenario: Undo after an edit

- **GIVEN** the current version 5 is an edit
- **WHEN** the user presses "Undo last change" and the request is repeated
- **THEN** version 6 is added once (reason `revert`, restored from 4), both answers are `200`, and "Change undone." shows once
