## ADDED Requirements

### Requirement: The dashboard's name is set once by AI

In an unscoped chat turn whose answer is `changes` and carries a `title` that differs from the dashboard's stored title, `POST /api/v1/dashboards/{id}/chat` SHALL apply the new title in exactly these cases, and SHALL otherwise drop it, so that the stored version, the answer's `dashboard` and the stored title keep the old name (no error, no repair, the widgets as the model wrote them):

1. **The first widget of an unnamed dashboard.** The dashboard has no widget, its title is exactly "Untitled dashboard" (the placeholder a draft stores when the person typed no name; one shared constant), and the answer adds at least one widget.
2. **A rename the person asked for.** The person's message contains the new title and the answer's `text` contains it too, both compared without letter case and without quotation marks.

When the dropped title is all the answer would change (the answer's widgets are the same as the dashboard's, so it changes no widget), the route SHALL NOT keep the model's text, which would claim a rename that did not happen. It SHALL store and return the answer as `outcome` `message` with the text “To rename the dashboard, tell me the exact name, like “Rename this to Sales”, or use the pencil.”, and write no version. When the answer also lists widgets, they are stored and the model's text stays.

A name that a person gave before the first widget (typed on the draft, or stored with the dashboard through the API) is never the placeholder, so AI does not replace it. A dashboard that already has a widget, a named empty dashboard, and a duplicate (which is stored with a name) are all the same: AI changes their name only in case 2. A turn with a widget selected still rejects a `title`. The pencil, Rename and `PUT /api/v1/dashboards/{id}` are not changed by this requirement: a person's own change of the name always applies.

#### Scenario: A named draft keeps its name

- **GIVEN** a draft named "Nina test" whose first request is "Revenue per month", and a model answer with `title` "Revenue overview" and one added widget
- **WHEN** the turn is stored
- **THEN** the dashboard's title is "Nina test" in the stored version, in the answer's `dashboard` and in the header, and the widget is added

#### Scenario: AI names an unnamed dashboard once

- **GIVEN** a dashboard titled "Untitled dashboard" with no widget, and an answer with `title` "Revenue overview" and one added widget
- **WHEN** the turn is stored
- **THEN** its title is "Revenue overview"
- **AND** a later answer with `title` "Monthly revenue" and a changed widget leaves the title "Revenue overview"

#### Scenario: Rename by asking in the chat

- **GIVEN** a dashboard "Revenue overview" with widgets, the message "Rename this to Sales" and an answer with `title` "Sales" and `text` "Renamed the dashboard to Sales."
- **WHEN** the turn is stored
- **THEN** the title is "Sales" and the answer says "Renamed the dashboard to Sales."

#### Scenario: A title the person did not ask for

- **GIVEN** a dashboard "Sales" with widgets, the message "Add a bar chart of orders by region" and an answer with `title` "Regional orders" and `text` "Added a bar chart of orders by region."
- **WHEN** the turn is stored
- **THEN** the title is still "Sales" and the bar chart is added

#### Scenario: A rename the message does not spell out

- **GIVEN** the message "Call it something shorter" and an answer with `title` "Sales" and `text` "Renamed the dashboard to Sales."
- **WHEN** the turn is stored
- **THEN** the title is unchanged, no version is written, and the answer is `outcome` `message` with the text “To rename the dashboard, tell me the exact name, like “Rename this to Sales”, or use the pencil.”, not “Renamed the dashboard to Sales.”

#### Scenario: A dropped name with widgets

- **GIVEN** an answer with `title` "Sales", a changed widget and `text` "Changed the chart and renamed the dashboard to Sales."
- **WHEN** the message did not name "Sales" and the turn is stored
- **THEN** the widget is stored, the title is unchanged and the text is the model's

#### Scenario: A duplicate is not renamed

- **GIVEN** a duplicate named "Sales (copy)" with widgets, and an answer to "Add a KPI card" that carries `title` "Sales dashboard"
- **WHEN** the turn is stored
- **THEN** the title is still "Sales (copy)"

#### Scenario: A widget is selected

- **WHEN** a turn has a widget as its scope and the answer carries a `title`
- **THEN** the answer is rejected as before ("One widget is selected: do not change the title.")

### Requirement: The chat's Undo sends undoTurn

The Undo of a turn (the icon button on the latest change, `chat-panel` "Undo is an icon button on the latest change") SHALL send `POST /api/v1/dashboards/{id}/revert` with `{ toVersion, undoTurn: true }`. The Restore of Version history and "Undo last change" of a widget SHALL NOT send it. After the answer the page SHALL show the title of the returned dashboard.

#### Scenario: Undo after a chat rename

- **GIVEN** a dashboard "Revenue overview" and a chat turn "Rename this to Sales" that stored version 4 with the title "Sales"
- **WHEN** the person presses Undo on that turn
- **THEN** the request is `{ toVersion: 3, undoTurn: true }` and the header shows "Revenue overview"

#### Scenario: Undo of the first widget keeps AI's name

- **GIVEN** a draft with no name whose first turn added a widget and named the dashboard "Revenue overview"
- **WHEN** the person presses Undo on that turn
- **THEN** the widget is gone and the header still shows "Revenue overview"
