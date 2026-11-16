## ADDED Requirements

### Requirement: Tokens only

Component styles SHALL take every duration and easing curve from the motion tokens. A literal duration or `cubic-bezier(` in design-system styles SHALL fail the test suite.

#### Scenario: A literal duration

- **WHEN** a design-system stylesheet contains `transition: opacity 150ms`
- **THEN** the check fails and names the file

### Requirement: Widget appears

A widget that changes from skeleton to content SHALL fade in and rise a few pixels over `--motion-duration-base` with `--motion-ease-enter`. Widgets that became ready in the same frame SHALL start `--motion-stagger` apart in layout order, with at most four steps; later widgets start with the fourth. A widget that becomes ready later SHALL start without delay.

#### Scenario: Six widgets ready together

- **WHEN** six widgets become ready in the same frame
- **THEN** the first starts at 0, the next three at 1, 2 and 3 staggers, and the fifth and sixth at 3 staggers

#### Scenario: A widget refreshes

- **WHEN** a widget with content runs again
- **THEN** it does not play the appear animation

### Requirement: Chart first draw

A line chart SHALL draw from left to right and a bar chart SHALL grow from its baseline over `--motion-duration-chart`, only the first time the chart has data in its mount. A re-run, a filter change, a sort or a resize SHALL NOT draw it again.

#### Scenario: A filter changes the data

- **WHEN** a chart that has already drawn gets new data
- **THEN** it shows the new data without a draw

### Requirement: Bars move after a sort

When the sort of a bar chart changes, each bar SHALL move to its new position over `--motion-duration-slow` with `--motion-ease-standard`.

#### Scenario: Sort by name

- **WHEN** the user changes the order from value to natural
- **THEN** the bars move to their new places and no bar changes length

### Requirement: Menus, popovers and tooltips

A menu, popover or tooltip SHALL appear over `--motion-duration-base` with `--motion-ease-enter` and disappear over `--motion-duration-fast` with `--motion-ease-exit`. It SHALL stay in the document and keep its focus handling until its exit has finished or, under reduced motion, until the fade has finished.

#### Scenario: A menu closes

- **WHEN** the user presses Escape in an open menu
- **THEN** focus returns to the trigger at once and the menu fades out over `--motion-duration-fast`

### Requirement: Inspector, dialog and scrim

The inspector and a dialog SHALL appear over `--motion-duration-slow` with `--motion-ease-enter`, the scrim fading in over the same time, and SHALL disappear over `--motion-duration-fast` with `--motion-ease-exit`. The inspector SHALL move with `--motion-ease-standard` when it resizes.

#### Scenario: A dialog opens

- **WHEN** a dialog opens
- **THEN** the scrim and the dialog fade in over `--motion-duration-slow`, and focus moves into the dialog at once

### Requirement: Skeleton to content and highlight

A skeleton SHALL cross-fade to its content over `--motion-duration-base`. A widget changed by the assistant SHALL be highlighted with a tint that appears over `--motion-duration-base` and fades over `--motion-duration-slow`, without moving the widget.

#### Scenario: The assistant changes a widget

- **WHEN** a widget is replaced by the assistant
- **THEN** it shows the tint, then loses it over `--motion-duration-slow`

### Requirement: Small controls

Hover, press and focus states, a checkbox and the tab underline SHALL change over `--motion-duration-fast`.

#### Scenario: Hover

- **WHEN** the pointer enters a button
- **THEN** its background changes over `--motion-duration-fast`

### Requirement: Reduced motion

Under `prefers-reduced-motion: reduce` every animation in this capability SHALL be only an opacity change over `--motion-duration-fast`, or none; nothing SHALL move, resize, draw or clip.

#### Scenario: Reduced motion on a chart

- **WHEN** the user prefers reduced motion and a chart first appears
- **THEN** it fades in over `--motion-duration-fast`, with no draw and no growth
