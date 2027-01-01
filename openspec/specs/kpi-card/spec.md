# kpi-card Specification

## Purpose
TBD - created by archiving change add-kpi-card. Update Purpose after archive.

## Requirements

### Requirement: KpiCard

`KpiCard` SHALL render the body of a widget: a `value` text on one line that is never cut with an ellipsis, in the style `kpi-xl` for the variant `default` and `kpi-m` for `compact`, in `text-default` only, followed by either a change row or a `ThresholdMeter`, never both. The card SHALL be a size container: under a card width of 260 px the `kpi-xl` value SHALL take the style `kpi-m` (a container query on the card; the Sparkline stays, this is not `compact`). When the value does not fit even then and the caller gave `shortValue` (the value abbreviated by its money rules, for example "$184.3K"), the card SHALL show `shortValue` and the full text (`valueTitle`, else `value`) SHALL be the tooltip of the value, which then takes the keyboard focus. The variant `default` SHALL also render a `Sparkline` that takes the remaining height; `compact` SHALL NOT. The card SHALL fill its container, with `space-2` between its parts, and SHALL NOT format the value or read data. When `threshold` is given the meter replaces the change row; otherwise the change row shows a `Delta`. When the card has `notes` or `lowConfidence`, the change row (or the meter's row) SHALL end with the one line of "A KPI's low-confidence badge and notes are one line", at the right, in the style `caption` (the label keeps its own truncation). `notes` (every note of the widget, in their order) is the prop; the old `note` string stays and means `notes` with that one text.

#### Scenario: Default form

- **WHEN** a card has `variant` `default`, `value` "$184,260", `current` 184260, `previous` 176850, `polarity` `higher_is_better`, `comparison` "vs Sep" and a `series`
- **THEN** it shows the value in `kpi-xl`, a Delta "+4.2%" with "vs Sep", and a Sparkline

#### Scenario: Compact form

- **WHEN** the variant is `compact`
- **THEN** the value is in `kpi-m` and there is no Sparkline

#### Scenario: A narrow card

- **WHEN** a default card is 207 px wide (a three-column widget on a six-column grid with the inspector open)
- **THEN** the value is in `kpi-m`, whole, with no ellipsis, and the Sparkline is still there

#### Scenario: Too long even for kpi-m

- **WHEN** the value "$1,344,500,000" does not fit the card at `kpi-m` and `shortValue` is "$1.3B"
- **THEN** the card shows "$1.3B" and its tooltip is "$1,344,500,000"

#### Scenario: Meter instead of change

- **WHEN** `threshold` is given
- **THEN** a ThresholdMeter is shown and no Delta, whatever `previous` is

#### Scenario: A note with a gap

- **WHEN** `notes` is ["no data Aug"] and the `series` has a missing value
- **THEN** the note is shown beside the Delta and the Sparkline line is broken at the gap

### Requirement: Delta

`Delta` SHALL show the change against the previous period, computed from `current`, `previous` and `polarity`. With no `previous` it SHALL show "No comparison" in the style `label` and `text-subtle`, with no arrow. With a `previous` of 0 the percentage cannot be computed, so it SHALL show the absolute change `current - previous` with a sign and the optional `unit` (for example "+12"), with the direction and result below. Otherwise the change SHALL be `(current - previous) / |previous|` as a percent with one decimal and a sign. A change whose size is below 0.5 % of `|previous|` SHALL be flat: result `neutral`, a right arrow, and the signed number. Any other change SHALL have the direction up or down, and the result SHALL be `favourable` or `unfavourable` by polarity (`higher_is_better`: up is favourable; `lower_is_better`: down is favourable) or `neutral` for polarity `neutral`, with the arrow still showing the direction. The colour SHALL tell good or bad and the arrow SHALL tell the direction. The arrow and the number SHALL use `data-semantic-favourable`, `-unfavourable` or `-neutral` by the result, the number the style `data`, the arrow `ArrowUp`, `ArrowDown` or `ArrowRight` at `size-icon`. The comparison text SHALL be in `label` and `text-subtle` and MAY be hidden with `showComparison` false.

#### Scenario: No good direction

- **WHEN** `current` is 110, `previous` is 100 and `polarity` is `neutral`
- **THEN** the result is neutral (grey), the arrow is up and the number is "+10.0%"

#### Scenario: Neutral fall

- **WHEN** `current` is 90, `previous` is 100 and `polarity` is `neutral`
- **THEN** the result is neutral, the arrow is down and the number is "-10.0%"

#### Scenario: Flat

- **WHEN** `current` is 100.3 and `previous` is 100
- **THEN** the result is neutral, the arrow is right and the number is "+0.3%"

#### Scenario: Previous is zero

- **WHEN** `current` is 12, `previous` is 0, `polarity` is `higher_is_better`, `comparison` is "vs Sep"
- **THEN** the text is "+12" with "vs Sep", the arrow is up and the result is favourable

#### Scenario: No previous

- **WHEN** `previous` is missing
- **THEN** the text is "No comparison" and there is no arrow

### Requirement: Sparkline

`Sparkline` SHALL draw the shape of a series, neutral only: a 1.5 px line in `icon-muted` with round caps that keeps its width when stretched, and an end dot of 6 px in `icon-default` with a 2 px `surface-default` ring on the last present value. A missing value (`null`) SHALL break the line with no bridge and no marker. It SHALL have no axes, gridlines, series colours or tooltip, SHALL draw nothing for fewer than two present values, and SHALL be hidden from assistive technology.

#### Scenario: A gap

- **WHEN** the series is `[1, 2, null, 4, 5]`
- **THEN** there are two line segments, the first through the first two values and the second through the last two

#### Scenario: Too short

- **WHEN** the series has one present value
- **THEN** nothing is drawn

### Requirement: ThresholdMeter

`ThresholdMeter` SHALL show a 6 px track of `surface-sunken` with radius `radius-mark`, a fill of `current / max` of its width and a 2 x 12 px marker in `icon-default` at `limit / max`, both clamped between 0 and 1. It SHALL take a `unit`, default `%`. With the unit `%`, `max` SHALL default to 100; with any other unit `max` SHALL be required. When `current` is above `limit` the fill, a `TriangleAlert` icon and the text "Above threshold" SHALL use `data-semantic-threshold`; a `current` above `max` SHALL stop the fill at 100 % and the status SHALL stay above. Otherwise the fill SHALL be `data-semantic-neutral` and the text "Below threshold" in `text-subtle`, with no icon. The limit text SHALL default to `limit <limit><unit>`, SHALL be in `data` and `text-subtle` at the right of the status, and the threshold colour SHALL appear only when the limit is crossed.

#### Scenario: Percent metric

- **WHEN** `current` is 97.4, `limit` is 85 and no `max` is given
- **THEN** the fill is 97.4 % wide, the marker is at 85 % and the text is "limit 85%"

#### Scenario: Other unit

- **WHEN** `unit` is "ms", `limit` is 800 and `max` is 1000
- **THEN** the marker is at 80 % and the text is "limit 800ms"

#### Scenario: Over the maximum

- **WHEN** `current` is 140 and `max` is 100
- **THEN** the fill is 100 % wide and the status is above

#### Scenario: Missing max for another unit

- **WHEN** `unit` is "ms" and `max` is not given
- **THEN** the type check fails

### Requirement: Token use

The stylesheet of these parts SHALL use only the exported variables, and the drift test SHALL cover them.

#### Scenario: A renamed token

- **WHEN** the stylesheet uses `--data-semantic-favorable`
- **THEN** the drift test fails naming the variable and the file

### Requirement: KpiCard grid sizes

The variant of `KpiCard` SHALL follow the drawn height of its widget: 2 rows (160 px) is `inline` ("The inline variant"), 3 rows or more is `default` (with the Sparkline taking the remaining height). A widget whose `props.variant` is `compact` SHALL be `compact` at every size. The width SHALL be anything from 2/12 of a row to the whole row, and the height anything from 2 to 8 rows (a KPI card is as high as its neighbours in a row); a wider or higher card is the same card with more room, with no other change. This replaces the sizes 3x2, 4x2, 3x3 and 4x3 as the only ones in use; the catalog sizes the prompt names stay (`layout-rules` "Sizes per component").

#### Scenario: Wider card

- **WHEN** the same `default` card is rendered at 3/12 and at 12/12 of a row
- **THEN** both show the same parts and only the width differs

#### Scenario: As high as a chart

- **WHEN** a KPI card shares a row with a line chart, 4 rows high
- **THEN** the card is 336 px high, `default`, and its Sparkline takes the height left under the value and the change row

### Requirement: Optional polarity

The `KpiCard` props SHALL accept an optional `polarity` with the values `higher_is_better`, `lower_is_better` and `neutral`. Any other value SHALL be rejected. A dashboard without it SHALL stay valid at the same version.

#### Scenario: A valid value

- **WHEN** a KpiCard has `polarity` `higher_is_better`
- **THEN** the widget validates

#### Scenario: An unknown value

- **WHEN** a KpiCard has `polarity` `good`
- **THEN** validation fails with the path of the prop

#### Scenario: A stored dashboard

- **WHEN** a dashboard saved before this change is validated
- **THEN** it is still valid at version 1

### Requirement: The inline variant

`KpiCard` SHALL have the variant `inline`: the value in `kpi-m` with the change row (or the `ThresholdMeter`) under it, as `compact`, and the `Sparkline` at the right of the value, taking the width left and the height of the value and the change row. The Sparkline SHALL be shown only when the card is at least 240 px wide (a container query on the card) and the card has a `series`; narrower, or with no series, `inline` looks as `compact`. The rules of the value (never cut, `shortValue` with its tooltip) SHALL be those of the other variants.

#### Scenario: Wide enough

- **WHEN** an `inline` card 280 px wide has a series
- **THEN** the Sparkline is at the right of the value, inside the 160 px of the card

#### Scenario: Too narrow

- **WHEN** the same card is 220 px wide
- **THEN** there is no Sparkline and the card looks as `compact`

#### Scenario: On the canvas

- **WHEN** a KPI card is drawn in a row of KPI cards, 2 rows high, without `props.variant`
- **THEN** the canvas renders it `inline`

### Requirement: A KPI compares complete periods

A KpiCard with a time bucket of week to year SHALL skip every trailing partial bucket: it shows the last complete one and its delta to the one before, and the Sparkline draws the partial end dashed with a hollow dot. With no complete bucket it shows the earliest partial one. A range with both ends is unchanged.

#### Scenario: November is partial

- **GIVEN** monthly values September 32, October 38, November 44 and data until 16 Nov
- **THEN** the card shows 38 with "+18.8%" vs Sep, not November, and the sparkline has three points, the last hollow

#### Scenario: One complete bucket

- **GIVEN** only August complete and September partial
- **THEN** the card shows August with "No comparison"

#### Scenario: Only a partial bucket

- **WHEN** the only bucket is November, partial
- **THEN** the card shows its value, "No comparison" and the note "Partial month · data until 16 Nov"

#### Scenario: No partial bucket

- **WHEN** the last bucket is complete
- **THEN** the card is as before

#### Scenario: Two partial buckets

- **GIVEN** October and November complete, December and January partial
- **THEN** the card shows November against October

### Requirement: The change is never cut by the note

In the change row the `Delta` with its comparison SHALL never be cut or shrunk. When the notes button does not fit beside it, the button SHALL go to its own line under the change and the note SHALL take one line. In the meter's row the status and the button SHALL be whole, and the limit text SHALL be cut with an ellipsis when there is no room. The card SHALL stay inside its widget at every size.

#### Scenario: Room for both

- **WHEN** a card 248 px wide shows "+14.6%" "vs Sep" and has two notes
- **THEN** the change is whole, "+1 note" is beside it, and the note is under them

#### Scenario: Not enough room

- **WHEN** the same card is 160 px wide
- **THEN** "+14.6% vs Sep" is whole, "+1 note" is on its own line under it, and one line of the note is under that

#### Scenario: A card two rows high

- **GIVEN** a KPI widget 160 px high
- **WHEN** its button is on its own line
- **THEN** the value, the change, the button and the note are all visible, none clipped

### Requirement: A KPI's notes are under the change

A `KpiCard` SHALL show its first note under the change row or the meter, `space-1` below it, as wide as the card, in `caption` and `text-subtle`. It SHALL take up to two lines, or one with a `ThresholdMeter`, and be cut at the end with an ellipsis. No note SHALL stand in the change row or the meter's row, and the line SHALL have no tooltip and no tab stop. This replaces the one line beside the change in "KpiCard".

#### Scenario: One note that fits

- **WHEN** a card has the one note "3 tickets dated after today excluded"
- **THEN** it is whole under the change, as plain text, and there is no button

#### Scenario: With a meter

- **WHEN** a card with a `threshold` has a note longer than one line
- **THEN** one line of it shows under the meter, cut with an ellipsis

#### Scenario: Beside a sparkline

- **WHEN** an `inline` card 336 px wide has a series and a note
- **THEN** the sparkline is beside the value and the change only, and the note is under both, as wide as the card

### Requirement: Low confidence is a note with its reason

With `lowConfidence` a `KpiCard` SHALL have the note "Low confidence · <reason>", "Low confidence" in `text-default`. The reason SHALL be the widget's stored assumptions, as in the chat row; with none it SHALL be "The model was unsure about this widget. Check the query before relying on it." The shell SHALL NOT draw its footer hint for such a KPI, and its dashed frame SHALL stay whichever note shows.

#### Scenario: A reason

- **GIVEN** a low-confidence KPI with the assumption "The amounts are added with and without VAT"
- **THEN** its note is "Low confidence · The amounts are added with and without VAT"

#### Scenario: Behind rows left out

- **GIVEN** the same KPI with a note about rows left out
- **THEN** that note shows, the button is "+1 note", and the frame is dashed

### Requirement: The notes button

When notes are not shown, the change row or the meter's row SHALL end with a button "+1 note" or "+<n> notes", `n` being the notes not shown. When every note is shown but the text is cut, it SHALL be "Full note". Otherwise there SHALL be no button. It is text in `label`, `text-muted`, underlined, `space-2` after the change, `text-default` on hover, with the usual focus ring, a target at least 24 px high, and `aria-expanded`.

#### Scenario: Three notes

- **WHEN** a card has three notes and none is about rows left out
- **THEN** the first shows and the button is "+2 notes"

#### Scenario: One long note

- **WHEN** the only note needs three lines
- **THEN** two lines show, cut with an ellipsis, and the button is "Full note"

#### Scenario: A long note and another

- **WHEN** the first of two notes is cut
- **THEN** the button is "+1 note"

#### Scenario: The card gets wider

- **WHEN** a card with "Full note" is widened until the note fits
- **THEN** the button is gone

### Requirement: The notes popover

Click, Enter or Space on the button SHALL open the design-system `Popover` with every note whole, the shown one included, one per line in the same order, in `label` and `text-default`, `space-2` apart. It SHALL be 248 px wide with a 1 px `border-default` and scroll when the window is too low. Esc, a press outside, a second press or focus leaving SHALL close it; after Esc focus SHALL be on the button. Hover SHALL NOT open it, and a press inside SHALL NOT select the widget.

#### Scenario: Open by keyboard

- **WHEN** the button "+2 notes" has focus and the person presses Enter, then Esc
- **THEN** the popover shows three notes on three lines, then closes with the focus on the button

#### Scenario: Two notes that show joined

- **WHEN** the card shows two notes joined with " · " and the popover opens
- **THEN** each is on its own line

#### Scenario: Press outside

- **WHEN** the popover is open and the person clicks another part of the page
- **THEN** it closes

### Requirement: A KPI with notes fits two rows

A `KpiCard` widget 2 rows high SHALL stay 160 px high with any number of notes. Its body SHALL have no padding above the value and at most 14 px below, so the value in `kpi-m`, the change row and two lines of note are all inside. This applies to every KPI 2 rows high, with or without notes, so values in a row line up. This replaces the padding under the last note of `canvas` "Widget content fits its row" for these cards.

#### Scenario: Two lines

- **GIVEN** a KPI 3 × 2 with a note two lines long
- **THEN** the card is 160 px high and both lines are whole and inside it

#### Scenario: Neighbours

- **GIVEN** a row of four KPIs 2 rows high, one with a note
- **THEN** their values and change rows are at the same height

### Requirement: The smallest sparkline

In the `inline` variant the `Sparkline` SHALL be drawn only when at least 48 px are left for it beside the value and the change row with its button. With less, neither the line nor the dot SHALL be drawn. This adds to the 240 px rule of "The inline variant".

#### Scenario: A long change row

- **WHEN** an `inline` card 250 px wide has a series and 30 px are left beside the change row
- **THEN** there is no line and no dot
