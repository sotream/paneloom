## MODIFIED Requirements

### Requirement: Routes and old links

The app SHALL serve `#/dashboards`, `#/dashboards/new`, `#/dashboards/<id>`, `#/sources`, `#/sources/<id>` and `#/settings/<tab>` with the tabs `general`, `data-privacy` and `access-tokens`. `#/build`, `#/build/<id>`, `#/access` and `#/settings` SHALL redirect, replacing the history entry, to `#/dashboards/new`, `#/dashboards/<id>`, `#/settings/access-tokens` and `#/settings/general`.

#### Scenario: An old dashboard link

- **WHEN** the app opens `#/build/abc`
- **THEN** the address becomes `#/dashboards/abc` and that dashboard shows, and Back does not return to `#/build/abc`

#### Scenario: A tab the role may not see

- **WHEN** a non-admin opens `#/settings/access-tokens`
- **THEN** the app shows the not-found screen "Page not found" with "The link may be wrong or out of date." and "Go to dashboards"

## ADDED Requirements

### Requirement: The not-found screens

A wrong address, a dashboard the person cannot open and a source the person cannot open SHALL each show one screen built from `EmptyState` with the illustration `paneloom-09` (`illustrations`) and one secondary `Button` (not primary: "New dashboard" in the top bar is the primary action). The screen SHALL be centred as every `EmptyState` ("The empty state is centred in its block"), with the heading in the one `h1` of the screen, which takes focus after the route change. The text SHALL be:

| Case | Heading | Text | Button, goes to |
| --- | --- | --- | --- |
| A wrong address, or a Settings tab the person cannot open (`#/settings/activity` and `#/settings/access-tokens` for a role that has no such tab) | Page not found | The link may be wrong or out of date. | Go to dashboards, `#/dashboards` |
| A dashboard that was deleted or that the person cannot open | Can't open this dashboard | It was deleted, or you don't have access. Ask the person who shared the link. | Go to dashboards, `#/dashboards` |
| A source that was deleted or that the person cannot open | Can't open this source | It was deleted, or you don't have access. Ask an admin. | Go to sources, `#/sources` |

In the two texts with two sentences the second sentence SHALL start on a new line (a line break, not a wrap that depends on the width). "Deleted" and "no access" SHALL be one screen: nothing on it, in its text, its title or its markup, SHALL tell the two cases apart, and the API answers the same for both (`404`). There SHALL be no separate "No access" screen for a dashboard or a source. In the top bar no section SHALL be current for a wrong address (no link has `aria-current="page"`), Dashboards SHALL be current for the dashboard screen and Sources for the source screen. A dashboard that goes away while it is open (the page learns of it by a `404` of a later request) SHALL show the dashboard screen, not "Page not found".

#### Scenario: A wrong address

- **WHEN** the app opens `#/nope`
- **THEN** `paneloom-09`, the heading "Page not found", the text "The link may be wrong or out of date." and a secondary "Go to dashboards" show, and no link of the top bar has `aria-current="page"`

#### Scenario: A Settings tab the role cannot open

- **WHEN** an editor opens `#/settings/access-tokens`
- **THEN** the same screen as for a wrong address shows

#### Scenario: A dashboard

- **GIVEN** `GET /api/v1/dashboards/d1` answers `404`
- **WHEN** `#/dashboards/d1` is opened
- **THEN** the heading "Can't open this dashboard", the text "It was deleted, or you don't have access." and, on a new line, "Ask the person who shared the link.", and "Go to dashboards" show, and Dashboards is the current link of the top bar

#### Scenario: A source

- **GIVEN** `GET /api/v1/sources/s1` answers `404`
- **WHEN** `#/sources/s1` is opened
- **THEN** the heading "Can't open this source", the text "It was deleted, or you don't have access." and, on a new line, "Ask an admin.", and "Go to sources" show, and Sources is the current link of the top bar

#### Scenario: Deleted and no access look the same

- **GIVEN** one dashboard that was deleted and one that exists but the person has no access to
- **WHEN** each is opened
- **THEN** both screens have the same text and markup

#### Scenario: A dashboard goes away while open

- **GIVEN** a dashboard is open and is deleted by another person
- **WHEN** the page learns of it
- **THEN** the dashboard screen ("Can't open this dashboard") shows, not "Page not found"

#### Scenario: The button is secondary

- **WHEN** any of the three screens is shown
- **THEN** its one button is a secondary `Button` that goes to the address of its row, and the screen holds one illustration, `paneloom-09`, `aria-hidden`, and one `h1`
