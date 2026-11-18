## ADDED Requirements

### Requirement: Create dashboard from a source

A source's item on the Sources page SHALL have a secondary "Create dashboard" button, named `Create dashboard on <name>`, for the roles `editor` and `admin` (a viewer has none). It SHALL remember the source as the one the next new dashboard starts on (the same stored choice the chat panel keeps) and go to `#/dashboards/new`; the page SHALL have no primary button of its own. A source just added SHALL show the button in its item at once and the app SHALL NOT navigate after adding: the person stays on Sources. While a dashboard is being created the button SHALL be disabled with a spinner, as in `app-navigation`.

#### Scenario: A source card

- **GIVEN** an editor and a source "CRM"
- **WHEN** the editor presses "Create dashboard on CRM"
- **THEN** the app goes to `#/dashboards/new` and the empty dashboard is created on "CRM"

#### Scenario: Right after adding

- **WHEN** a source is connected or a CSV is uploaded
- **THEN** the dialog closes, the person is still on Sources, and the new item shows "Create dashboard"

#### Scenario: A viewer

- **WHEN** a viewer opens Sources
- **THEN** no item has "Create dashboard"
