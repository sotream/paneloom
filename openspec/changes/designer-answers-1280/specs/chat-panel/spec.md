## ADDED Requirements

### Requirement: One focus ring in the message field

The field of `MessageBox` SHALL show its focus ring and focused border only while its text input has focus. While Send, Stop, the source trigger or Ideas has keyboard focus, only that button SHALL show a ring. This holds on the start screen and in the panel.

#### Scenario: Tab to Send

- **WHEN** the person tabs from the text input to Send, on the start screen and in the panel
- **THEN** the ring leaves the field and only Send has one

#### Scenario: The ideas menu

- **WHEN** the ideas menu is open and focus is in the text input
- **THEN** the field keeps its ring

## MODIFIED Requirements

### Requirement: The Show rows dialog

`Show rows` SHALL open a 1040 px dialog titled with the finding (“3 tickets dated after today”). The finding's column comes first, on `surface-sunken` in `body-strong`. Under the table: “All <n> rows. Values as in the file.” or “First 20 of <n> rows. Values as in the file.” (“database” for a database). Values are not formatted. The table header stays while the rows scroll. In a narrow window the table scrolls sideways and the first column stays.

#### Scenario: Many rows

- **WHEN** the finding covers 164 rows
- **THEN** 20 show, over “First 20 of 164 rows. Values as in the file.”

#### Scenario: The header stays

- **WHEN** 20 rows are scrolled down in a low window
- **THEN** the column names are still visible above the rows

### Requirement: The footer of the Show rows dialog

The footer SHALL hold, on one row, the line about the rows at the left and `Keep` (`secondary`) and `Exclude` (`primary`), size `m`, at the right. Where they do not fit on one row the line goes above and the buttons stay side by side; they stack only when the two do not fit the width together. They do what they do on the card and close the dialog. Close, `Esc` and the scrim change nothing.

#### Scenario: Closed

- **WHEN** the person presses `Esc`
- **THEN** no decision is stored

#### Scenario: A 400 px window

- **WHEN** the dialog is shown in a 400 px window
- **THEN** `Keep` and `Exclude` are side by side, under the line about the rows
