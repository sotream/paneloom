## ADDED Requirements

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

## MODIFIED Requirements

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

## REMOVED Requirements

### Requirement: A KPI's low-confidence badge and notes are one line

**Reason**: The designer moved the notes under the change (#1280, 1 Jan 2027).
**Migration**: "A KPI's notes are under the change", "Low confidence is a note with its reason" and "The notes button".

### Requirement: The KPI line has a tooltip

**Reason**: The line is gone; a tooltip is easy to miss (#1280).
**Migration**: "The notes popover".
