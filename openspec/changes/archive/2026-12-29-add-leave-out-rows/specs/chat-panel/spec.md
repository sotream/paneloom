## ADDED Requirements

### Requirement: The row finding card

The panel SHALL draw `propose_rows` as the question, then a card in the look of the spelling merge: header “After today” or the value, and “<n> of <total> rows”; the effect text; one right-aligned row `Show rows`, `Keep` (`ghost`), `Exclude` (`secondary`), size `s`. Buttons show only on the latest undecided row finding, while no turn runs, to a person who can edit. A pick in flight disables them.

#### Scenario: An editor

- **WHEN** 3 future tickets of 8,978 are found
- **THEN** the card reads “After today” and “3 of 8,978 rows”, with the three buttons in order

#### Scenario: Decided

- **WHEN** the finding is decided
- **THEN** its card has no buttons

#### Scenario: Excluded

- **WHEN** an editor presses `Exclude`
- **THEN** the answer ends with “Version N” and Undo, as any change

### Requirement: The effect text of the card

The text SHALL be “Excluding them changes the numbers in this dashboard and <k> other(s). The rows stay in your file, so you can include them again.”, and with no other dashboard “… the numbers in this dashboard.” For a value, “They raise the averages.” or “They raise the total.” comes first. A database source says “database” for “file”. One row reads “it”.

#### Scenario: One other dashboard

- **WHEN** `others` is 1
- **THEN** the first sentence ends “in this dashboard and 1 other.”

### Requirement: The Show rows dialog

`Show rows` SHALL open a 1040 px dialog titled with the finding (“3 tickets dated after today”). The finding's column comes first, on `surface-sunken` in `body-strong`. Under the table: “All <n> rows. Values as in the file.” or “First 20 of <n> rows. Values as in the file.” (“database” for a database). Values are not formatted. In a narrow window the table scrolls sideways and the first column stays.

#### Scenario: Many rows

- **WHEN** the finding covers 164 rows
- **THEN** 20 show, over “First 20 of 164 rows. Values as in the file.”

### Requirement: The footer of the Show rows dialog

The footer SHALL hold, on one row, the line about the rows at the left and `Keep` (`secondary`) and `Exclude` (`primary`), size `m`, at the right. They do what they do on the card and close the dialog. Close, `Esc` and the scrim change nothing.

#### Scenario: Closed

- **WHEN** the person presses `Esc`
- **THEN** no decision is stored
