## ADDED Requirements

### Requirement: A Period row in Choices, and "Change period" leads to it

The Query tab SHALL show, for a widget whose query has a period, a row "Period: <the period as `describeQuery` writes it>" with the source AI, after the direction lines, whose "Change" (editors) opens the Edit tab with the AI field prefilled `Change this: "Period: <text>". Instead: `. The row SHALL NOT be in Copy for AI. The empty state's "Change period" SHALL open the inspector on the Query tab, scroll the Choices list to this row and focus its "Change" button (a viewer, who has none, gets the row's text focused).

#### Scenario: From the empty state

- **WHEN** an editor presses "Change period" on an empty widget
- **THEN** the Query tab opens with the Period row in view and its "Change" button focused

#### Scenario: Not copied

- **WHEN** the widget is copied for AI
- **THEN** the "Choices:" section has no Period line (the period is in "What it shows")
