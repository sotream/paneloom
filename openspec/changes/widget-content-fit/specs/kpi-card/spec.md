## MODIFIED Requirements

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

## ADDED Requirements

### Requirement: A KPI's low-confidence badge and notes are one line

A `KpiCard` SHALL show its badge (`lowConfidence`, the text "Low confidence", `caption` in `text-default`) and then its notes (`caption`, `text-subtle`) as one line joined with " · ", in the slot at the right of the `Delta` (or of the meter's status row): one line, cut at the end with an ellipsis, never wrapped, never making the card taller. The badge comes first, so it is cut last. The shell SHALL NOT draw its footer hint for a `low_confidence` KPI; the dashed frame stays.

#### Scenario: A badge and two notes

- **GIVEN** a `KpiCard` 3 × 2 (160 px) with `lowConfidence` and the notes "9 of 3,436 rows have no Amount" and "Ticket no repeats: 400 rows, 380 distinct"
- **THEN** the change row ends with the line "Low confidence · 9 of 3,436 rows have no Amount · Ticket no repeats: 400 rows, 380 distinct", cut with an ellipsis when the card is narrow, the card is 160 px high, and there is no footer

#### Scenario: The tooltip by keyboard

- **WHEN** the line is reached with Tab
- **THEN** a tooltip shows the hint, then the first note, then the second, each on its own line, the line has an `aria-describedby` to it, and Esc closes it with the focus kept on the line

#### Scenario: One short note

- **WHEN** a card with one note that fits and no badge is shown
- **THEN** the line is plain text with no tab stop and no tooltip

#### Scenario: Too narrow for the badge

- **WHEN** the card is 207 px wide and the `Delta` takes 90 px
- **THEN** the line shows "Low confidence · …" cut at the end, and the badge is whole before the notes are cut

### Requirement: The KPI line has a tooltip

The one line SHALL have a `Tooltip`: first the canvas's low-confidence hint when there is a badge ("Low confidence. The model was unsure about this widget. Check the query before relying on it."), then each note on its own line. The line SHALL be one tab stop when it has a badge or is cut, plain text otherwise. Its text SHALL be in the page for assistive technology, never only in the tooltip.

#### Scenario: The tooltip by keyboard

- **WHEN** the line is reached with Tab
- **THEN** a tooltip shows the hint, then the first note, then the second, each on its own line, the line has an `aria-describedby` to it, and Esc closes it with the focus kept on the line

#### Scenario: One short note

- **WHEN** a card has one note that fits and no badge
- **THEN** the line is plain text with no tab stop and no tooltip

#### Scenario: Assistive technology

- **WHEN** a screen reader reads the card with a badge and two notes
- **THEN** it reads "Low confidence", then both notes, whole, even where the eye sees them cut
