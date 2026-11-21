# tooltip Specification

## Purpose
TBD - created by archiving change add-tooltip-and-polish. Update Purpose after archive.

## Requirements

### Requirement: Tooltip

`Tooltip` SHALL show a short text for the element it wraps. The bubble SHALL have the background `surface-popover`, a 1 px `border-strong` border, radius `radius-control`, shadow `shadow-popover`, the text style `label` in `text-default`, a height of 24 px, a width of at most 240 px, and no arrow. It SHALL open above the trigger 500 ms after the pointer enters, at once when the trigger gets keyboard focus, and SHALL close when the pointer leaves, on blur and on Esc. It SHALL have `role="tooltip"`, be referenced by `aria-describedby` on the trigger, never take focus, and not render for an empty text. It SHALL use only exported variables.

#### Scenario: Hover delay

- **WHEN** the pointer enters the trigger
- **THEN** the bubble is not shown before 500 ms and is shown after

#### Scenario: Keyboard focus

- **WHEN** the trigger gets focus from the keyboard
- **THEN** the bubble is shown at once

#### Scenario: Esc

- **WHEN** the bubble is shown and Esc is pressed
- **THEN** it closes and focus stays on the trigger

### Requirement: Tooltip on icon-only buttons

`IconButton` SHALL show a Tooltip with the text of its `aria-label`, unless it has a `tooltip` prop, which is shown instead. `ShowQuery` without a label SHALL show the tooltip "Show query" whatever its accessible name is ("Show query for Leads"), so that a voice command that reads the visible text works.

#### Scenario: Icon button

- **WHEN** an `IconButton` has `aria-label` "Edit" and is focused from the keyboard
- **THEN** a tooltip "Edit" is shown

#### Scenario: Show query

- **WHEN** an icon-only `ShowQuery` with the accessible name "Show query for Leads" is focused from the keyboard
- **THEN** the tooltip reads "Show query"
