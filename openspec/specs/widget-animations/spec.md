# widget-animations Specification

## Purpose
TBD - created by archiving change widget-animations. Update Purpose after archive.

## Requirements

### Requirement: Tokens only

Component styles SHALL take every duration and easing curve from the motion tokens. A literal duration or `cubic-bezier(` in design-system styles SHALL fail the test suite. The only duration without a token is the highlight hold of 1200 ms, which is a constant in the canvas code and not in design-system styles.

#### Scenario: A literal duration

- **WHEN** a design-system stylesheet contains `transition: opacity 150ms`
- **THEN** the check fails and names the file

### Requirement: No artificial delay

Content SHALL never be held back to play an animation. A widget with data SHALL be shown as soon as it is ready; an animation only decorates its appearance.

#### Scenario: Data arrives

- **WHEN** a widget's data arrives
- **THEN** the widget starts to appear in that frame, delayed only by the stagger of widgets that became ready together

### Requirement: Widget appears

A widget that becomes ready SHALL fade in and rise 4 px over `--motion-duration-base` with `--motion-ease-enter`. Widgets that became ready in the same frame SHALL start `--motion-stagger` apart in layout order, with at most five positions (the delay is the position, at most 4, times `--motion-stagger`: 240 ms at most); later widgets start with the fifth. A widget that becomes ready later SHALL start without delay.

#### Scenario: Six widgets ready together

- **WHEN** six widgets become ready in the same frame
- **THEN** the first starts at 0, the next four at 1, 2, 3 and 4 staggers, and the sixth at 4 staggers

#### Scenario: A widget refreshes

- **WHEN** a widget with content runs again
- **THEN** it does not play the appear animation

### Requirement: Chart first draw

A line chart SHALL draw from left to right, its dashed incomplete-bucket segment drawing together with the line, and a bar chart SHALL grow from its axis, over `--motion-duration-chart` with `--motion-ease-standard`, only the first time the chart has data when a dashboard is assembled or opened. A table and a KPI SHALL only fade in. A KPI value SHALL NOT count up from zero. A new query, a filter, a refine, a sort, a chart/table switch or a resize SHALL NOT draw the chart again.

#### Scenario: A line with an incomplete bucket

- **WHEN** a line chart with a dashed last segment first appears
- **THEN** the solid line and the dashed segment draw together, left to right

#### Scenario: A table or a KPI card first appears

- **WHEN** a table widget or a KPI card first appears
- **THEN** it has no draw and no growth and appears like any widget (fade and 4 px rise)

### Requirement: New data after a filter or refine

After a filter or a refine (a new query) the widget SHALL show its loading state as before, and the new data SHALL fade in over `--motion-duration-base`, with no redraw and no growth.

#### Scenario: A filter changes the data

- **WHEN** a chart that has already drawn gets new data
- **THEN** it shows the new data with a fade over `--motion-duration-base` and without a draw

### Requirement: Sort and chart to table

When no new data is needed, a sort change SHALL move each bar to its new position over `--motion-duration-slow` with `--motion-ease-standard`, and a switch between chart and table SHALL cross-fade the two.

#### Scenario: Sort by name

- **WHEN** the user changes the order from value to natural
- **THEN** the bars move to their new places and no bar changes length

#### Scenario: Chart to table

- **WHEN** the user switches a widget from chart to table
- **THEN** the chart fades out while the table fades in, with no query

### Requirement: Menus and popovers

A menu or popover SHALL appear by fading in and rising 4 px from its trigger over `--motion-duration-base` with `--motion-ease-enter`, and SHALL disappear over `--motion-duration-fast` with `--motion-ease-exit`. A tooltip SHALL fade in and out with the same durations and curves, without a rise. The element SHALL stay in the document until its exit has finished.

#### Scenario: A menu closes

- **WHEN** the user presses Escape in an open menu
- **THEN** focus returns to the trigger at once and the menu fades out over `--motion-duration-fast`

### Requirement: Inspector

The inspector SHALL slide in from the right over `--motion-duration-slow` with `--motion-ease-standard`, and the canvas SHALL shrink in sync with it, or the inspector SHALL overlay the canvas as the chat-panel change decides. It SHALL disappear over `--motion-duration-fast` with `--motion-ease-exit`. The canvas width transition is the only layout animation allowed; the widget grid never animates its own width, height or position.

#### Scenario: The inspector opens beside the canvas

- **WHEN** the inspector opens and the canvas keeps room for it
- **THEN** the inspector slides in and the canvas width shrinks over the same time and curve

### Requirement: Dialog and scrim

A dialog SHALL appear by scaling from 0.98 to 1 and fading in over `--motion-duration-slow` with `--motion-ease-enter`, the scrim fading in over the same time, and SHALL disappear over `--motion-duration-fast` with `--motion-ease-exit`.

#### Scenario: A dialog opens

- **WHEN** a dialog opens
- **THEN** the scrim fades in and the dialog scales from 0.98 to 1 while fading in over `--motion-duration-slow`, and focus moves into the dialog at once

### Requirement: Skeleton to content

A skeleton SHALL cross-fade to its content over `--motion-duration-base`.

#### Scenario: Data arrives

- **WHEN** a skeleton's widget becomes ready
- **THEN** the skeleton fades out as the content fades in over `--motion-duration-base`

### Requirement: Highlight of a changed widget

A widget changed through the chat SHALL be highlighted by an `accent-wash` fill over its body: in over `--motion-duration-base`, held for 1200 ms, out over `--motion-duration-slow`. The highlight SHALL NOT move the widget and SHALL be separate from the selected state.

#### Scenario: The assistant changes a widget

- **WHEN** a widget is replaced through the chat
- **THEN** it shows the wash, keeps it 1200 ms, then loses it over `--motion-duration-slow`

#### Scenario: A selected widget is changed

- **WHEN** the widget is selected and changed through the chat
- **THEN** the wash plays and, when it ends, the widget is still selected

### Requirement: Small controls

Hover, press and focus states, a checkbox and the tab underline SHALL change over `--motion-duration-fast`.

#### Scenario: Hover

- **WHEN** the pointer enters a button
- **THEN** its background changes over `--motion-duration-fast`

### Requirement: Reduced motion

Under `prefers-reduced-motion: reduce` every animation in this capability SHALL lose its movement (shifts, scale, drawing, growth, bar move, stagger, shimmer; `transform`, `width`, `clip-path`, `top`) but SHALL NOT become instant: the state change SHALL be an opacity change over `--motion-duration-fast`, and `opacity` transitions SHALL stay on. A sort SHALL be a cross-fade: the content fades out, the bars are placed at once, the content fades in. A panel's width SHALL change at once and its content SHALL fade in.

#### Scenario: Reduced motion on a chart

- **WHEN** the user prefers reduced motion and a chart first appears
- **THEN** it fades in over `--motion-duration-fast`, with no draw and no growth

#### Scenario: Reduced motion on a sort

- **WHEN** the user prefers reduced motion and changes the sort of a bar chart
- **THEN** the bars fade out, are placed in the new order, and fade in over `--motion-duration-fast`, with no bar visibly moving

#### Scenario: Reduced motion on the inspector

- **WHEN** the user prefers reduced motion and opens the inspector
- **THEN** the canvas width changes at once and the inspector content fades in over `--motion-duration-fast`

### Requirement: The wash waits until its widget is in view

The wash of "Highlight of a changed widget" SHALL start once the widget shows its data and is in view: at least half of it visible, and not under the Ask AI sheet of a narrow window. A widget that is out of view SHALL keep its wash for when it comes into view, and play it once.

#### Scenario: Below the screen

- **WHEN** a changed widget has its data but is below the screen
- **THEN** it has no wash, and the wash plays when the widget comes into view

#### Scenario: Under the sheet

- **GIVEN** a narrow window with Ask AI open as a sheet
- **WHEN** an answer adds a widget, and the person then closes the sheet
- **THEN** the wash plays after the sheet is closed
