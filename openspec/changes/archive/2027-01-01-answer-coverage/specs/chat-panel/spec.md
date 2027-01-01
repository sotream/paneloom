## MODIFIED Requirements

### Requirement: Clarify

The options of a clarifying question SHALL stay `Button` of size `s`, secondary, and wrap onto more lines when they do not fit, unless the question has `coverage`: then every option is a `ChatOption` ("Answers that cover different rows"). Options are shown under the latest answer only, while no turn runs. While such a question is open, the placeholder of the field SHALL be "Or type your answer".

#### Scenario: Options wrap

- **WHEN** a question has three long options and no `coverage` in a 340 px panel
- **THEN** they are secondary `s` buttons that wrap onto further lines

#### Scenario: The placeholder under an open question

- **WHEN** the latest message is a question with options
- **THEN** the field's placeholder is "Or type your answer", and after the person answers the usual placeholder returns

## ADDED Requirements

### Requirement: Answers that cover different rows

A question with `coverage` SHALL show its options as `ChatOption` buttons, one per row, the full width of the chat, `space-2` apart. The first line is the option, the second what it covers. The text SHALL wrap and never be cut. All options of a question look the same. A pick SHALL post the first line as the person's message, and the options go. The accessible name holds both lines.

#### Scenario: Three answers

- **WHEN** a question about the basis of sales has `coverage` in a 340 px panel
- **THEN** three stacked buttons of equal width show, each with two lines

#### Scenario: A pick

- **WHEN** the person picks "Only amounts without VAT"
- **THEN** their message reads "Only amounts without VAT", with no count

### Requirement: The second line of an answer

The second line SHALL read "<rows> of <total> rows", or "All <total> rows" when it covers all, with grouped digits; then ", <months>" when the entry has dates, as "Jan–Aug", with the year when the table's dates cross a calendar year; then ", mixed" when the entry is `mixed`. Code writes it from `coverage`, never the model.

#### Scenario: Part of the year

- **WHEN** an entry has 2,096 of 3,044 rows from January to August
- **THEN** the line reads "2,096 of 3,044 rows, Jan–Aug"

#### Scenario: Everything

- **WHEN** the option has no filter
- **THEN** the line reads "All 3,044 rows, mixed"

#### Scenario: No rows

- **WHEN** a filter keeps none
- **THEN** the line reads "0 of 3,044 rows"

### Requirement: The look of ChatOption

`ChatOption` SHALL be a button with a 1 px `border-control` border, `radius-control`, `space-2` padding on all sides and the `surface-default` fill. The first line is `control` in `text-default`, the second `label` in `text-muted`, both 12/16, on the left. Hover is `surface-hover`; focus is the focus ring of a secondary `Button`; both themes use the same tokens.

#### Scenario: The size

- **WHEN** both lines fit on one line each
- **THEN** the button is 50 px high

#### Scenario: Focus

- **WHEN** the option is reached with Tab
- **THEN** it shows the focus ring, and Enter or Space picks it
