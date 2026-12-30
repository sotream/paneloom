# merged-value-marker Specification

## Purpose
TBD - created by archiving change value-merge-rules. Update Purpose after archive.

## Requirements

### Requirement: A merged value carries an info marker

Where a widget shows a value that is an active rule's name, in a column it reads, it SHALL show `MergedMarker` after the value: `InfoIcon`, 16 px, `text-muted`, in a focusable button that opens on hover, focus and click or tap, closes on `Escape`, blur or a second press, and carries `aria-expanded`. Its accessible name is the popover's title. A value equal to a rule's name by chance carries it too. The marker replaces the caption “4 spellings of Kyiv merged”.

#### Scenario: A bar chart

- **GIVEN** a bar chart by `city` with a category `Kyiv` made by a rule of four spellings
- **THEN** the row shows `Kyiv`, the (i) button after it, and no caption under the chart

#### Scenario: A KPI

- **GIVEN** a KPI card whose query filters `city` equal to `Kyiv`
- **THEN** the (i) button sits next to the card's title

#### Scenario: A table cell

- **GIVEN** a table with a `city` text column
- **THEN** the cells whose text is the rule's name carry the marker, the others do not

#### Scenario: Keyboard

- **WHEN** the marker is focused with Tab and Enter is pressed
- **THEN** the popover opens, Escape closes it and returns focus to the marker

### Requirement: The popover is not clipped by its widget

The marker's popover (`Popover`, design system) SHALL be in the browser's top layer with the placement of `Menu` (`useTopLayer`, `popover="manual"`): not clipped by the widget, above the marker when there is no room below, `space-1` from it and `space-2` from the window's edge. It takes focus-within without trapping. With no Popover API it stays in the page, as `Menu` does. The rules are read from `GET .../value-rules` once per dashboard view and source, and again after a change.

#### Scenario: Not clipped

- **GIVEN** a marker at the bottom of a widget whose body hides overflow
- **WHEN** the popover opens
- **THEN** it is fully visible over the next widget, and above the marker when the window has no room below

#### Scenario: Seven spellings

- **GIVEN** a rule of seven spellings
- **THEN** the popover lists the five largest and “and 2 more”, the title reads “Merged from 7 spellings”, and the last line ends with “Full list in Value rules”, a link

#### Scenario: Reduced motion

- **WHEN** the person prefers reduced motion
- **THEN** the popover appears with no movement, as other floating panels do

### Requirement: Where the marker sits

The marker SHALL sit: `BarChart` after the category label, outside the cut text; `LineChart` after the series name in the legend (with end labels, in a legend line, none for one series); `DataTable` after a `text` cell's text; filter options and the chosen value after the label; a `KpiCard` or a widget with no per-value label, next to the title (`WidgetShell` `marker` slot) when its query filters on the merged value.

#### Scenario: A long name

- **WHEN** a bar's category is cut
- **THEN** the marker stays visible after it

### Requirement: What the popover holds

The popover SHALL hold, in order: its title (`label`); up to 5 spellings, monospace, each with its rows at the right, largest first (quoted for an invisible difference); “and <k> more” when there are more; and one `text-muted` line. The title is “Merged from <n> spellings”, or for a renamed rule “Renamed from <spelling>”, the spelling with the most rows.

#### Scenario: A renamed value

- **GIVEN** a rule of `in_app` (900 rows) and `In_App` (3) renamed to `in app`
- **THEN** the title reads “Renamed from in_app” and both spellings and counts follow

### Requirement: The popover says who decided

The last line SHALL be “Merged by you” for the maker of the rule, “Merged by <name>” for everybody else, and “Merged manually” with no known author. For a renamed rule it is “Renamed by you”, “Renamed by <name>” or “Renamed manually”, from `renamedBy`. Only with “and <k> more”, and only for a person who can open the Value rules list, it SHALL continue “. Full list in Value rules”. “Your decision” and “Up to 5 shown” are not shown.

#### Scenario: A colleague

- **GIVEN** a rule of two spellings made by Ana
- **WHEN** another person opens the popover
- **THEN** the last line is “Merged by Ana”

#### Scenario: No author

- **GIVEN** a rule with no actor
- **THEN** the last line is “Merged manually”

### Requirement: Value rules in the popover is a link

In “Full list in Value rules”, “Value rules” SHALL be a link to the source's Value rules list, scrolled to the rule's column, reachable by pointer and keyboard without the popover closing. A person who cannot open that list SHALL see “and <k> more” alone, with no such sentence.

#### Scenario: Follow the link

- **GIVEN** a rule of seven spellings
- **WHEN** the person presses “Value rules” in the popover
- **THEN** the source page opens at the column's rules

#### Scenario: No access to the list

- **WHEN** the person cannot open the Value rules list
- **THEN** the popover shows “and 2 more” and no “Full list in Value rules”

### Requirement: The popover title weight

The title of the merged-value popover SHALL be in `label` at weight 500 (the `control` text style).

#### Scenario: Title

- **WHEN** the popover is open
- **THEN** its title is at weight 500
