## MODIFIED Requirements

### Requirement: Opening a dashboard

`#/build/<dashboardId>` SHALL load `GET /api/v1/dashboards/<id>`, show its canvas and the heading "Build" with the dashboard title as a `h2`; the textarea starts empty and building then makes a new dashboard. `404 dashboard_not_found` shows the screen of `app-navigation` "The not-found screens" for a dashboard: the heading "Can't open this dashboard" and the button "Go to dashboards".

#### Scenario: Open

- **GIVEN** `GET /api/v1/dashboards/d1` answers `{ id: "d1", sourceId: "s1", title: "CRM overview", version: 3, updatedAt: "...", dashboard: D }`
- **WHEN** `go("#/build/d1")`
- **THEN** the `h2` "CRM overview" and the four widgets are shown

#### Scenario: Not found

- **GIVEN** the call answers `404`
- **THEN** "Can't open this dashboard" and "Go to dashboards" are shown
