## MODIFIED Requirements

### Requirement: Create dashboard from a source

A source card SHALL have a secondary `s` (28 px) button with the `plus` icon labelled "Create dashboard", with the accessible name "Create dashboard on <name>", for the roles `editor` and `admin` (a viewer has none), at the bottom of the card. Pressing it SHALL go to `#/dashboards/new` and open a draft with this source chosen (`chat-panel`, "The source of a draft"); it SHALL store nothing and SHALL NOT change the remembered last used source. The page SHALL have no primary button of its own. A source just added SHALL show the button in its card at once and the app SHALL NOT navigate after adding: the person stays on Sources. Pressing the button sends no request, so it SHALL have no busy state or spinner (`app-navigation`, "New dashboard is created once").

#### Scenario: A source card

- **GIVEN** an editor and a source "CRM"
- **WHEN** the editor presses "Create dashboard on CRM"
- **THEN** the app goes to `#/dashboards/new`, the draft has "CRM" chosen, and no `POST /api/v1/dashboards` is sent

#### Scenario: Right after adding

- **WHEN** a source is connected or a CSV is uploaded
- **THEN** the dialog closes, the person is still on Sources, and the new card, washed with `accent-wash` once, shows "Create dashboard"

#### Scenario: A viewer

- **WHEN** a viewer opens Sources
- **THEN** no card has "Create dashboard"
