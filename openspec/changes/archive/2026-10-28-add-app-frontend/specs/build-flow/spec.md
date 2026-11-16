## ADDED Requirements

Scenarios use the fixtures of `app-shell` and `source-screens`. `GEN(x)` is the answer `200` of `POST /api/v1/generate` with the body `x`. `OK` is `{ status: "ok", dashboardId: "d1", version: 1, dashboard: D, widgets: [<one ok outcome per widget of D>], trace: { model: "m", promptIds: ["generate@1"] } }`. `RUN` answers `POST /api/v1/dashboards/d1/widgets/<id>/run` with a result fitting the widget (the `canvas` spec lists them). `REQUEST` is `"Show leads per month and per stage"`.

### Requirement: The build screen

`#/build` SHALL show the heading "Build", a select "Data source" (the sources by name; absent when there is one source, which is then used), a textarea "Describe your dashboard" (`maxlength` 2000, with the help "Say what you want to see. Be specific about the period and the measure."), and a button "Build dashboard" that is disabled while the text is empty after trimming, no source exists, or a build runs. With no source the screen SHALL instead show the text "Connect a data source first." and a link "Go to Sources". Before the first build the canvas area SHALL show the first-run text "Your dashboard will appear here." The textarea SHALL submit with Ctrl+Enter or Cmd+Enter.

#### Scenario: No source

- **GIVEN** `GET /api/v1/sources` answers an empty list
- **WHEN** `go("#/build")`
- **THEN** "Connect a data source first." and the link "Go to Sources" are shown and there is no textarea

#### Scenario: Ready

- **GIVEN** one source
- **THEN** "Data source" is absent, "Your dashboard will appear here." is shown, and "Build dashboard" is disabled until text is typed

#### Scenario: Several sources

- **GIVEN** two sources
- **THEN** the select "Data source" lists both, the first selected, and the choice is sent as `sourceId`

### Requirement: Generating

Pressing "Build dashboard" SHALL call `POST /api/v1/generate` with `{ sourceId, request }` (the trimmed text; plus `priorClarifications` after a clarification) and, while waiting, show `role="status"` "Building your dashboard..." and a button "Cancel" that aborts the request (the screen returns to its state before, with the text kept, and no alert). On `status` `"ok"` the app SHALL show the canvas of the returned dashboard, set the location to `#/build/<dashboardId>` (without a new history entry), and show `role="status"` "Dashboard built." On `"partial"` the same plus a notice (`role="status"`, heading "Some widgets could not be built") that lists each failed outcome as "<component or widget> was left out" with the count of its issues, and the text "Describe the missing part again, or edit another widget." On `"clarification"` the app SHALL show the question as text and one button per option (2 to 4), keeping the textarea; pressing an option SHALL call generate again with `priorClarifications` raised by one and the request extended as in `design.md` decision 11; after two clarifications in a row the screen shows no more option buttons for a third (the model layer does not ask a third). On `"failed"` the app SHALL show `role="alert"` with the sentence for `error.code` and the button "Try again" (which repeats the call): `provider_unreachable` "The model could not be reached. Check that Ollama is running."; `provider_timeout` "The model took too long to answer."; `remote_not_allowed` "This server is set to use a remote model, which is not allowed. See Settings."; `provider_cancelled` no alert; any other code "The model could not build a valid dashboard. Try rephrasing your request." HTTP errors map as in `app-shell` (`404 source_not_found` "That data source no longer exists.", `502 source_unreachable` "The data source could not be reached.", others generic).

#### Scenario: Build

- **GIVEN** `GEN(OK)`
- **WHEN** the user types `REQUEST` and presses "Build dashboard"
- **THEN** the call body is `{ sourceId: "s1", request: REQUEST }`, "Building your dashboard..." showed meanwhile, then "Dashboard built." and the four widgets of `D` are shown, and `location.hash` is `#/build/d1`

#### Scenario: Cancel

- **GIVEN** a generate call that never answers
- **WHEN** the user presses "Cancel"
- **THEN** the request was aborted, the textarea still holds `REQUEST`, and no alert is shown

#### Scenario: Partial

- **GIVEN** `GEN({ status: "partial", dashboardId: "d1", version: 1, dashboard: <D without leads-per-month>, widgets: [ok, { index: 1, id: "leads-per-month", component: "LineChart", status: "error", issues: [i1, i2] }, ok, ok], trace })`
- **THEN** the notice "Some widgets could not be built" lists "LineChart was left out" with "2 issues", and three widgets are shown

#### Scenario: Clarification

- **GIVEN** `GEN({ status: "clarification", clarification: { question: "Which period?", options: ["Week", "Month"] }, trace })` and then `GEN(OK)`
- **WHEN** the user builds and presses "Month"
- **THEN** the question and two buttons were shown, the second call carries `priorClarifications: 1` and a `request` equal to `REQUEST + "\n\nClarification: Which period? - Month"`, and the canvas shows

#### Scenario: Request length

- **GIVEN** a request of 1990 characters and a clarification whose line is 40 characters
- **THEN** the second request is at most 2000 characters and ends with the clarification line

#### Scenario: Failures

- **GIVEN** `GEN({ status: "failed", error: { code: "provider_unreachable", message: "x" }, trace })`
- **THEN** the alert "The model could not be reached. Check that Ollama is running." and "Try again" are shown, and pressing "Try again" repeats the call

#### Scenario: Other failure codes

- **WHEN** the codes `provider_timeout`, `remote_not_allowed`, `invalid_dashboard` come in turn
- **THEN** the three sentences above are shown

#### Scenario: Raw text stays out

- **GIVEN** `error.message` `SELECT secret FROM x` and `error.issues` with values
- **THEN** neither appears in the DOM

### Requirement: Opening a dashboard

`#/build/<dashboardId>` SHALL load `GET /api/v1/dashboards/<id>`, show its canvas and the heading "Build" with the dashboard title as a `h2`; the textarea starts empty and building then makes a new dashboard. `404 dashboard_not_found` shows "Dashboard not found" with a link "Go to Dashboards".

#### Scenario: Open

- **GIVEN** `GET /api/v1/dashboards/d1` answers `{ id: "d1", sourceId: "s1", title: "CRM overview", version: 3, updatedAt: "...", dashboard: D }`
- **WHEN** `go("#/build/d1")`
- **THEN** the `h2` "CRM overview" and the four widgets are shown

#### Scenario: Not found

- **GIVEN** the call answers `404`
- **THEN** "Dashboard not found" and "Go to Dashboards" are shown
