## ADDED Requirements

### Requirement: Switch thumb and disabled colours

The thumb of `Switch` SHALL be 12 px, 2 px from the outer edge of the 28 × 16 px track (Figma 377:4092). `disabled`: off, the track is `surface-sunken` with a `border-default` border and the thumb is `border-strong`; on, the track and its border are `border-strong` and the thumb is `surface-default`. This replaces the 10 px thumb and the disabled colours of “Switch”; the rest of it stays.

#### Scenario: Size

- **WHEN** a switch is off and on
- **THEN** the 12 px thumb starts 2 px from the left edge of the track, then ends 2 px from its right edge

#### Scenario: Disabled

- **WHEN** a disabled switch is off and on
- **THEN** the thumb is `border-strong` on `surface-sunken`, then `surface-default` on `border-strong`, with no opacity

### Requirement: FileDrop error inside the zone

In `error` the zone SHALL hold, centred, `circle-alert` in `status-error`, the title “Couldn’t read this file” (`body-strong`), the reason (`label`, `text-subtle`) and the button “Choose another file” (`s`), as Figma 378:4083. With no single file to name (none chosen, several dropped) the reason stands in the title's place and the button is “Choose file”. The reason is the one `role="alert"` and describes the input; the field's hint stays under the zone. This replaces the error of “FileDrop”.

#### Scenario: A bad file

- **WHEN** `report.pdf` is dropped
- **THEN** the zone shows the icon, “Couldn’t read this file”, the reason and “Choose another file”, and the reason is nowhere else on the page

#### Scenario: No file

- **WHEN** Upload is pressed with no file
- **THEN** the zone reads “Choose a CSV file to upload.” with “Choose file”, and no title about reading

### Requirement: FileDrop while a file is over it

While a file is dragged over the zone it SHALL show the `upload` icon in `accent-fill`, “Drop to upload” (`body-strong`) and “Up to 50 MB · comma, semicolon or tab separated” (`label`, `text-subtle`), with no button, in place of its content (Figma 378:4064). The zone's height SHALL NOT change, and the border and fill are those of “FileDrop”.

#### Scenario: Over and out

- **WHEN** a file is dragged over the zone, across its content, and out
- **THEN** the drop text shows the whole time it is over, the content before it is back after, and the zone keeps its height

## MODIFIED Requirements

### Requirement: Upload CSV uses the drop zone and says what to do

Upload CSV SHALL use `FileDrop` labelled "File" (required), `accept=".csv,.tsv,text/csv,text/tab-separated-values"`, with the hint "Comma, semicolon or tab separated. Up to 50 MB, 1,000,000 rows and 200 columns. Paneloom keeps a copy: later changes to your file won't show here until you replace it." An error is inside the zone and the hint stays. Choosing or dropping an accepted file SHALL select it and prefill "Name". No `Notice` about the sandbox or formulas SHALL show.

#### Scenario: Choose a file

- **WHEN** the user chooses `sales.csv` with the keyboard-operated button
- **THEN** the zone shows `sales.csv` and its size, "Name" is "Sales" and there is no "Key" field

#### Scenario: Not a CSV

- **WHEN** `report.pdf` is dropped
- **THEN** the zone is in `error` with "That is not a CSV or TSV file. Choose a file that ends in .csv or .tsv. In a spreadsheet, use Save as and pick CSV." and no request is made

#### Scenario: A tab separated file

- **WHEN** `sales.tsv` is chosen, and a file `data.txt` with the type `text/tab-separated-values`, and `data.txt` with the type `text/plain`
- **THEN** the first two are accepted (the zone shows the name and size) and the third is refused with the message of "Not a CSV"

#### Scenario: Two files

- **WHEN** two files are dropped
- **THEN** the zone is in `error` with "Drop one file at a time. Choose the file you want to upload." and neither is kept

#### Scenario: Too large before sending

- **WHEN** a file of 52428801 bytes is chosen
- **THEN** the zone is in `error` with the message for a file above the limit, and no request is made

#### Scenario: The malformed row text

- **WHEN** the table of messages is read for a `csv_malformed` failure with `row` 7
- **THEN** the text starts "Row 7 could not be read. Row 1 is the column names.", mentions comma, semicolon and tab, and does not contain "separated by commas"

#### Scenario: A file the server rejects

- **GIVEN** the server answers `422` `csv_invalid` with `reason` `csv_malformed`, `row` 5 and the file `sales.csv`
- **WHEN** the user presses "Upload"
- **THEN** the zone shows the error for a row with too many values naming row 5 ("Row 5 has more values than the header has columns. ..."), no code is shown, the form keeps its values and focus is on the file button

#### Scenario: Cancel

- **GIVEN** an upload that does not finish
- **WHEN** the user presses "Cancel" in the zone
- **THEN** the request was aborted, the zone is `selected` again, the status region says "Upload cancelled." and no error is shown

#### Scenario: Every error has a message

- **WHEN** the table of messages is checked against the loader's error codes and the statuses of the route
- **THEN** every code that the route can return, and every status listed in the design, has a message, and a code that is not known gets the generic message for a rejected file

### Requirement: The ideas menu popup (2 of 4)

It is built from `ComboboxMenu`, `MenuSection` and `MenuMessage` and has the look of "The SelectMenu popup": the top layer, `surface-popover`, a 1 px `border-strong` border, `radius-widget`, `shadow-popover`, `space-1` padding top and bottom.

It SHALL be as wide as its anchor (the field), with no minimum of 280 px, and above it, 4 px (`space-1`) from its top edge, flipping below under the rule of `chat-panel` "Accessibility, themes and widths of the ideas menu".

#### Scenario: More than eight rows

- **GIVEN** the menu holds 30 rows
- **THEN** the menu is 378 px high where there is room, and its list scrolls, and ArrowDown past the last visible row scrolls the active row into view

### Requirement: The ideas menu popup (3 of 4)

The menu SHALL be at most 378 px high, border and padding included, and at most the room on its side of the field less `space-4`, whichever is smaller, and its list scrolls past that; the sections have no sticky label.

A row SHALL be a `ComboboxMenu` option with a 16 px leading icon in `icon-muted` (`aria-hidden`), `surface-hover` when active, and its text in `body` (13/20) on one line with an ellipsis.

#### Scenario: Little room above

- **GIVEN** the field is 120 px from the top of the viewport
- **THEN** the menu flips below the field and still lies inside the viewport

#### Scenario: Room for 300 px

- **GIVEN** 316 px between the top of the viewport and the menu's place above the field
- **THEN** the menu is 300 px high and scrolls

### Requirement: ComboboxMenu rows keep control text

A `ComboboxMenu` option SHALL have the box of a `MenuItem` (`size-control-m` high, `0 space-3` padding) with its text in `control`, whatever text style `MenuItem` uses. The rows of `IdeasMenu` are the one exception: `body`.

#### Scenario: An option

- **WHEN** a `ComboboxMenu` other than the ideas menu is open
- **THEN** its rows are 32 px high with `control` text
