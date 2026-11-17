## ADDED Requirements

### Requirement: First-run logo

In addition to "Sources list and first run", when `GET /api/v1/sources` has answered `{ "sources": [] }` the first-run state SHALL show the animated logo of `animated-logo` once, after the `h1` and above the first-run sentence, for an admin and for anyone else. The logo SHALL be inserted when that state appears (so it plays then), and SHALL NOT be shown while the sources are loading, when the load has failed, or when the list has sources. The first-run sentence, the two actions and the roles are unchanged. The logo SHALL NOT take part in the focus order and SHALL NOT change what the heading, the status text or the actions announce.

#### Scenario: First run

- **GIVEN** `GET /api/v1/sources` answers `{ "sources": [] }`
- **WHEN** `go("#/sources")`
- **THEN** "Loading sources..." is shown first with no logo; then the heading "Sources", one element with the role `img` and the name "Paneloom", the first-run text and both actions

#### Scenario: Sources exist

- **GIVEN** the answer holds one source
- **THEN** there is no `#paneloom-p` on the screen

#### Scenario: The load fails

- **GIVEN** `GET /api/v1/sources` answers `500`
- **THEN** the alert "The sources could not be loaded." is shown and there is no logo; after "Try again" answers `{ "sources": [] }` the logo is inserted and plays

#### Scenario: Not an admin

- **GIVEN** the person is a viewer and the list is empty
- **THEN** the logo is shown above "No data source yet. Ask an admin to connect one."

#### Scenario: The list becomes empty

- **GIVEN** an admin deletes the last source
- **THEN** the first-run state appears and the logo is inserted and plays once
