## MODIFIED Requirements

### Requirement: The Edit tab has three sections

The Edit tab SHALL show, top to bottom, "Settings", then "History" (the History section is collapsed to its latest 5 rows, see its requirement), then, last and under a line, the button "Remove widget" ("Remove widget in the Edit tab"). The AI field of an earlier version ("Refine this widget") is not in this tab: a change in words is made in the Ask AI panel. The Direction select SHALL NOT be in the Query tab. The direction line the Query tab shows from `props.polarity` SHALL have a "Change" button for editors that opens the Edit tab with the "Which change is good" field of that line (the column's row for a table) focused; viewers SHALL see the line without the button.

#### Scenario: The order

- **WHEN** an editor opens the Edit tab
- **THEN** "Settings" and "History" appear in that order, so the settings do not move down as the history grows, and "Remove widget" is last, under a line

#### Scenario: Change on the direction line

- **WHEN** an editor presses "Change" on the line "Higher is better" of a KPI card
- **THEN** the Edit tab opens with the "Which change is good" control focused

## ADDED Requirements

### Requirement: Remove widget in the Edit tab

The last thing of the Edit tab, under a line (a 1 px `border-default` rule), SHALL be a ghost `Button`, size `m`, with the icon `trash-2` and the label "Remove widget", for every type of widget, wherever the Edit tab is shown (so not for a person who cannot edit). It SHALL open a `confirm` `Dialog` (`dialog-notice`, focus on Cancel, Escape and the scrim cancel) titled `Remove “<title>”?` (the widget's name by the rule of `chat-panel` "A row title names the widget", curly quotes), with the text "You can bring it back from Version history." and the buttons "Cancel" and "Remove widget" (primary). When the widget has alerts, the text SHALL start with "1 alert on this widget will stop working." or "<n> alerts on this widget will stop working." (n above 1) and then continue with the sentence above. The alerts counted are those of the dashboard whose `widgetId` is the widget's (the read that the Alerts tab makes); a widget of a type that cannot have alerts has none. When the alerts cannot be read as the dialog opens, the dialog SHALL show no sentence about alerts and no message that they could not be checked.

Pressing "Remove widget" SHALL save the dashboard through the removal of the chat: the same function (`withoutWidgets`: the widget leaves, a `Filter` that targeted only it leaves with it and one that targeted more keeps the others, every empty row closes) and the same `PUT /api/v1/dashboards/:id` with `baseVersion`, with no `change` and no `appliesMessageId`. The save is a new version; no API change is needed. After the save the dialog SHALL close, the inspector SHALL close, the selection and the scope chip SHALL be cleared and the empty rows SHALL have closed, as after a removal in the chat. Version history lists the new version, and restoring the version before brings the widget back. No toast and no Undo button SHALL be shown after the removal: Version history is the way back. The widget is not removed by the Delete key, nor by an action in its header. On a conflict (`409`) the dashboard SHALL reload and say so, and on any other failure the widget SHALL stay, the dialog SHALL stay open and show the error in a `Notice` with `role="alert"`; nothing is removed unless the save answered `200`.

#### Scenario: The button

- **WHEN** an editor opens the Edit tab of each of a `KpiCard`, a `LineChart`, a `BarChart`, a `DataTable` and a `Filter`
- **THEN** each shows, last and under a line, a ghost `m` button "Remove widget" with the `trash-2` icon

#### Scenario: The dialog

- **WHEN** an editor presses "Remove widget" on the widget "MRR by country"
- **THEN** a confirm dialog "Remove “MRR by country”?" with "You can bring it back from Version history.", "Cancel" and a primary "Remove widget" shows, and focus is on Cancel

#### Scenario: A widget with alerts

- **GIVEN** a KPI card with 1 alert, and another with 2
- **WHEN** "Remove widget" is pressed on each
- **THEN** the texts start with "1 alert on this widget will stop working." and "2 alerts on this widget will stop working.", each followed by "You can bring it back from Version history."

#### Scenario: Cancel

- **WHEN** the dialog is cancelled with Cancel, Escape or the scrim
- **THEN** nothing is saved and the inspector stays open on the widget

#### Scenario: Confirm

- **GIVEN** a dashboard at version 5 with a chart that alone occupies rows 2 and 3, and a table that starts at row 4
- **WHEN** the person removes the chart through the dialog
- **THEN** one `PUT` with `baseVersion` 5 stores version 6 without the chart and with the table moved up to row 2, the dialog and the inspector close, no widget is selected and no scope chip shows

#### Scenario: Undo through Version history

- **WHEN** the person restores version 5 from Version history after the removal
- **THEN** the chart is back in its place

#### Scenario: A Filter goes with its only target

- **GIVEN** a `Filter` that targets only the removed widget
- **WHEN** the widget is removed
- **THEN** the Filter is removed too, as in the chat

#### Scenario: A failed save

- **GIVEN** the save answers `500`
- **WHEN** the person presses "Remove widget" in the dialog
- **THEN** the widget stays, the dialog stays open with an error `Notice`, and no version is added

#### Scenario: A viewer

- **WHEN** a person who cannot edit selects a widget
- **THEN** there is no Edit tab and no "Remove widget"
