# tooltip Specification

## Purpose
TBD - created by archiving change add-tooltip-and-polish. Update Purpose after archive.

## Requirements

### Requirement: Tooltip

`Tooltip` SHALL show a short text for the element it wraps. The bubble SHALL have the background `surface-popover`, a 1 px `border-strong` border, radius `radius-control`, shadow `shadow-popover`, the text style `label` in `text-default`, a height of at least 24 px, a width of at most 240 px, and no arrow. A text that does not fit in 240 px SHALL wrap (a long word breaks), so the bubble grows in height and the whole text is readable; this holds for every tooltip. It SHALL open above the trigger 500 ms after the pointer enters, at once when the trigger gets focus the person moved (the keyboard: Tab, Shift+Tab, arrows), never when a script moved the focus (see "A dialog’s focus moves do not open a tooltip"), and SHALL close when the pointer leaves, on blur and on Esc. It SHALL have `role="tooltip"`, be referenced by `aria-describedby` on the trigger, never take focus, and not render for an empty text. It SHALL use only exported variables.

#### Scenario: Hover delay

- **WHEN** the pointer enters the trigger
- **THEN** the bubble is not shown before 500 ms and is shown after

#### Scenario: Keyboard focus

- **WHEN** the trigger gets focus from the keyboard
- **THEN** the bubble is shown at once

#### Scenario: Esc

- **WHEN** the bubble is shown and Esc is pressed
- **THEN** it closes and focus stays on the trigger

#### Scenario: A long text

- **WHEN** the text is longer than fits in 240 px
- **THEN** the bubble is 240 px wide at most, the text wraps onto as many lines as it needs, nothing is cut with an ellipsis, the bubble stays inside the viewport, and its height is more than 24 px

#### Scenario: Focus moved by a script

- **WHEN** a script puts focus on the trigger (a dialog’s initial focus, or the focus a closing dialog returns)
- **THEN** no bubble is shown, and it opens on hover, or on the next focus the person moves there

### Requirement: Tooltip on icon-only buttons

`IconButton` SHALL show a Tooltip with the text of its `aria-label`, unless it has a `tooltip` prop, which is shown instead. `ShowQuery` without a label SHALL show the tooltip "Show query" whatever its accessible name is ("Show query for Leads"), so that a voice command that reads the visible text works.

#### Scenario: Icon button

- **WHEN** an `IconButton` has `aria-label` "Edit" and is focused from the keyboard
- **THEN** a tooltip "Edit" is shown

#### Scenario: Show query

- **WHEN** an icon-only `ShowQuery` with the accessible name "Show query for Leads" is focused from the keyboard
- **THEN** the tooltip reads "Show query"

### Requirement: A dialog’s focus moves do not open a tooltip

A tooltip SHALL NOT open because a dialog moved focus by itself: neither the initial focus a dialog sets when it opens (on its "Close" button, or on the control the type names) nor the focus it returns to the element that opened it when it closes. Hover and keyboard focus the person moved (Tab, Shift+Tab, arrows) SHALL open the tooltip as before, also inside a dialog and also on the same button a moment later. This is the designer’s #921 (point 3).

#### Scenario: Version history opens

- **WHEN** Version history opens and focus goes to its "Close" button
- **THEN** the "Close" tooltip is not shown, and it is shown when the person hovers the button or tabs away and back to it

#### Scenario: A dialog closes

- **WHEN** a dialog closes and focus returns to the button that opened it
- **THEN** that button shows no tooltip until the pointer enters it or the person moves focus to it again
