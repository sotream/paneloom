## MODIFIED Requirements

### Requirement: Line chart is the design-system component

The frontend's `LineChart` widget SHALL render the design-system `LineChart` with the measure columns of the run result as series (at most 4, in column order), the time dimension and its bucket for the X labels, `yFormat` and the source's currency for the Y ticks and the tooltip values, and the `partialBuckets` fact for the partial ends, and SHALL measure the widget body and pass its width and height. The frontend's own line chart, its series colours and dash patterns, and its legend SHALL be removed. The visible "Show as table" toggle SHALL stay as it is today (view-only, not saved; in table view the chart is replaced by the table of the result's columns); the design-system component's visually hidden table is the chart's own text alternative and is separate from it. The labels SHALL be chosen by series count, width and layout: one series none; two to four series end labels when the body is at least 560 px wide and the legend otherwise; the small size (4x3) SHALL be a widget of at most three rows (`layout.h <= 3`), or a body shorter than 110 px, and SHALL draw one series with two ticks per axis. `showLegend` SHALL stay accepted and SHALL change nothing; `variant: "area"` SHALL stay accepted and SHALL have no visual effect. The frontend SHALL NOT set a threshold (the dashboard contract has none).

#### Scenario: One series

- **WHEN** a line chart has one measure
- **THEN** it has no legend and no end labels, even when `showLegend` is true

#### Scenario: Three series in a wide widget

- **WHEN** a line chart has three measures and its body is 568 px wide
- **THEN** it shows end labels, the plot 84 px narrower

#### Scenario: A 6x4 widget on the real canvas

- **WHEN** a widget 4 rows high has a chart body 676 px wide and 150 px high and three measures
- **THEN** it shows end labels and more than two ticks on each axis, not the small size

#### Scenario: Three series in a narrow widget

- **WHEN** the body is 360 px wide and 240 px high and the widget is 4 rows high
- **THEN** it shows the legend above the plot

#### Scenario: A 4x3 widget with several series

- **WHEN** the widget is 3 rows high and the chart has three measures
- **THEN** it draws the first series with two ticks per axis and a note "Showing 1 of 3 series"

#### Scenario: More than four measures in stored data

- **WHEN** a stored dashboard's run result has six measure columns
- **THEN** four series are drawn and a note reads "Showing 4 of 6 series"

#### Scenario: The date labels

- **WHEN** the dimension has a day or week bucket
- **THEN** the X labels read like "12 Jan", never "2026-01-12"

#### Scenario: Show as table

- **WHEN** the person selects "Show as table" on a line chart
- **THEN** the chart is replaced by the table of the result's columns and the button reads "Show as chart"; selecting it again restores the chart
