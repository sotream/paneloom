# merged-value-marker Specification

## Purpose
TBD - created by archiving change value-merge-rules. Update Purpose after archive.

## Requirements

### Requirement: A merged value carries an info marker

Where a widget shows a value that a rule of its source made (the label that is a rule's name, for a column that the widget's query reads as a dimension, and the column has an active rule), the widget SHALL show a small marker after the value: `InfoIcon`, 16 px, `text-muted`, in a button (`MergedMarker`, design system) with the accessible name “Merged from <n> spellings” (n the rule's value count). The marker replaces the caption “4 spellings of Kyiv merged” of 16 Nov, which SHALL NOT be shown. The marker SHALL be a focusable `button` (no hover-only), opening on hover, focus and click or tap, closing on `Escape`, blur or a second press, and SHALL carry `aria-expanded`. Where it can sit today, from the code of the renderers: `BarChart` (after the category label, outside the truncated text, so that a long name cuts and the marker stays), `LineChart` (after a series name in the legend, `labels: "legend"`; the end labels are SVG text and carry none, so a chart with `labels: "end"` shows the marker in a legend line instead, or none when it has one series), `DataTable` (after the text of a `text` cell, the cell keeps its tooltip), `FilterOption` and the filter's chosen-value text (after the label), and `KpiCard` and any widget with no per-value label (a number only): next to the widget title in `WidgetShell` (the title gets a `marker` slot), for a KPI whose query filters on a merged column, with the same popover. A widget whose labels are not a rule's name has no marker, and a value equal to a rule's name by chance (not produced by the rule) is not distinguished by the code and carries the marker as well, which the popover's list makes plain.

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

The marker's popover (`Popover`, design system, a small floating panel) SHALL be placed in the browser's top layer with the placement of `Menu` (`useTopLayer`, `popover="manual"`), so that it is not clipped by the widget's `overflow`, floats over neighbouring widgets, and opens above the marker when there is no room below (and below by default), with `space-1` between them and `space-2` to the window's edge. It SHALL hold, in this order: the title “Merged from <n> spellings” (`label`), up to 5 spellings, each in the monospace style with its row count at the right (“"Kyiv " 1”), the largest first (the quotes of “What a finding card shows” for a spelling with an invisible difference), “and <k> more” when more, and the line “Your decision. Up to 5 shown; full list in Choices.” in `text-muted`. The spellings and counts come from `GET /api/v1/sources/:id/value-rules` (read once per dashboard view and per source, and again after a rule changes). It is not a tooltip: it takes focus-within without trapping it. In a test DOM with no Popover API it stays in the page, placed by its stylesheet, as `Menu` does.

#### Scenario: Not clipped

- **GIVEN** a marker at the bottom of a widget whose body hides overflow
- **WHEN** the popover opens
- **THEN** it is fully visible over the next widget, and above the marker when the window has no room below

#### Scenario: Seven spellings

- **GIVEN** a rule of seven spellings
- **THEN** the popover lists the five largest and “and 2 more”, and the title reads “Merged from 7 spellings”

#### Scenario: Reduced motion

- **WHEN** the person prefers reduced motion
- **THEN** the popover appears with no movement, as other floating panels do
