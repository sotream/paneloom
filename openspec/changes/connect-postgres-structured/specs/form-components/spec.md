## MODIFIED Requirements

### Requirement: Validation timing

Every form of the frontend that uses `FormField` SHALL follow one policy. A format error of a value that is not empty (for example a host that holds `postgres://`, or a port that is not a number from 1 to 65535) SHALL appear when the field loses focus the first time, and then be re-evaluated on every change, so it disappears as soon as the value is valid; nothing SHALL be reported while the person is typing a value for the first time. An empty required field SHALL be reported on submit (not on blur of a field the person never filled in), and after that on blur and on change. On submit all fields SHALL be validated; when any is invalid no request SHALL be sent, every error SHALL be shown, and focus SHALL move to the first invalid control in document order (a `FileDrop`'s control is its file input). The submit button SHALL NOT be disabled by missing or invalid input; it is disabled only while a request is in flight. A failure of the server that belongs to one field (a `400 invalid_request` with an issue path such as `/name`, `/host`, `/port`, `/database`, `/user`, `/password` or `/schema`; for a form that still has a key field, a key already used, `409 source_key_taken`) SHALL be shown as the error of that field and move focus to it; a failure that does not belong to one field SHALL stay a `Notice` with `role="alert"` at the top of the form, as today (in the Connect form it is above the buttons, where the designer drew the result of a test). A server error on a field SHALL clear when the person edits that field. Messages SHALL say what is wrong and how to fix it, in sentence case, with a full stop, and SHALL NOT contain an error code, a status, an identifier of the code or the raw text of the server.

#### Scenario: A format error on blur

- **WHEN** the user types `postgres://db` in "Host" and moves to the next field
- **THEN** the Host field shows the error and the hint is hidden; typing `db` clears the error at once

#### Scenario: Nothing while typing

- **WHEN** the user types `p` in the empty "Host" field and has not left it
- **THEN** no error is shown

#### Scenario: Submit with an empty form

- **WHEN** the user presses "Connect" with every field empty
- **THEN** no request is sent, the Name, Host, Database, User and Password fields all show their error, "Connect" was not disabled, and focus is on Name

#### Scenario: A server error that belongs to a field

- **GIVEN** the server answers `400` with an issue at `/host`
- **WHEN** the user presses "Connect"
- **THEN** "Host" shows its sentence, focus is on Host, no top `Notice` is shown, and editing Host clears the message

#### Scenario: A failure that belongs to no field

- **GIVEN** the server answers `422 source_unreachable` with `reason` `other`
- **THEN** a `Notice` with `role="alert"` above the buttons of the form says "The database did not accept the connection. Check the details and try again." and no field is marked invalid

#### Scenario: No codes

- **WHEN** any message of a form is collected in a test
- **THEN** none contains `csv_`, `source_`, a three-digit status or the word "error code"

### Requirement: The connection and token forms use the form components

The Connect PostgreSQL form, the Upload CSV form and the token form of Settings -> Access tokens SHALL be built from `FormField` with `TextField`, `PasswordField`, a native select or textarea (below) and, for the file, `FileDrop`; `src/ui` SHALL export the thin wrappers the screens use, and screens SHALL import only from `src/ui`. In the Connect form "Name" (required), "Host", "Port", "Database" and "User" (required) and "Password" (required, a `PasswordField` with `autoComplete="off"` and `noun` "password", so the names are "Show password" and "Hide password") are fields, and "Schema" (optional) is a field inside the collapsed "Advanced" section; "SSL mode" is a native select with a value always, and the currency select stays a `FormField` with its hint (the content of the form is in `source-screens`). In the token form "Token name" (required) is a `TextField`, and "Role" and "Expires" are native selects with a value always, so they are neither required nor optional. The sign-in field "Access token" SHALL be a `PasswordField` with `autoComplete="off"` and `noun` "token", and the sign-in button keeps its present behaviour. `SelectInput` and `TextArea` SHALL render their native `select` and `textarea` inside `FormField` with the same border, radius, fill, focus ring and error state as `TextField` through the class `pl-field-native` (CSS only); a design-system `Select` and `TextArea` come with the designer's later components. The messages are: Name empty "Enter a name for this source."; Host empty "Enter the host name or IP address of the database server."; Database empty "Enter the name of the database."; User empty "Enter the database user."; Password empty "Enter the password of this user."; Token name empty "Enter a name for the token, so you can tell it apart later."; File missing "Choose a CSV file to upload." The password SHALL be cleared after a failed submit and SHALL never be in the DOM outside its input.

#### Scenario: The password field

- **WHEN** the Connect form is open
- **THEN** "Password" is an input with `type="password"` and `autocomplete="off"`, with a button named "Show password" after it

#### Scenario: The secret stays out of the DOM

- **WHEN** the form is submitted with the password `pw-canary`, after the value was shown and hidden
- **THEN** `document.body.innerHTML` does not contain `pw-canary` and the Password input is empty after a failure

#### Scenario: The token form

- **WHEN** "Create token" is pressed with an empty "Token name"
- **THEN** no request is sent, the field shows "Enter a name for the token, so you can tell it apart later." and has focus, and the button was not disabled

#### Scenario: Sign-in

- **WHEN** the sign-in screen is shown in token mode
- **THEN** "Access token" is a `PasswordField` with `type="password"`, `autocomplete="off"` and a button named "Show token"

#### Scenario: Optional and required in the Connect form

- **WHEN** the Connect form is read by role
- **THEN** the textbox "Schema (optional)" exists, "Name", "Host", "Port", "Database", "User" and "Password" have `aria-required="true"`, and none of the labels has an asterisk

### Requirement: Upload CSV uses the drop zone and says what to do

The Upload CSV form SHALL use `FileDrop` with `accept=".csv,text/csv"` under the label "CSV file" (required) with the hint "One .csv file, up to 50 MB, 1,000,000 rows and 200 columns." (the limits of the server: 52428800 bytes, `maxRows` 1000000, `maxColumns` 200). A file is accepted for upload when exactly one file is given, its name ends in `.csv` (any case) or its type is `text/csv`, it is not empty and it is not larger than 52428800 bytes; otherwise the field SHALL show the error of the first failed check and no file is kept. Choosing or dropping an accepted file SHALL select it, prefill "Name" from the file name without extension (there is no "Key" field; the key is shown as the hint under Name, see `source-screens`). On submit the form SHALL call `POST /api/v1/sources/csv` as today, without a `key`, with the zone in `uploading` and its Cancel aborting the request: after Cancel the zone is `selected` again with the file, the form keeps its values and no error is shown. A failure SHALL be shown according to the table in the design (message and what to do, per status, error and reason): a failure caused by the file is the error of the zone, a failure caused by the server, or the name is shown as the validation policy says (a `Notice` or the error of the name), and in both cases the person keeps the form. No message SHALL contain a code. The text "The file is stored in this server's sandbox database. Formulas are not run." stays.

#### Scenario: Choose a file

- **WHEN** the user chooses `sales.csv` with the keyboard-operated button
- **THEN** the zone shows `sales.csv` and its size, "Name" is `sales` and the hint under it ends with "Key: sales"

#### Scenario: Not a CSV

- **WHEN** `report.pdf` is dropped
- **THEN** the zone is in `error` with "That is not a CSV file. Choose a file that ends in .csv. In a spreadsheet, use Save as and pick CSV." and no request is made

#### Scenario: Two files

- **WHEN** two files are dropped
- **THEN** the zone is in `error` with "Drop one file at a time. Choose the file you want to upload." and neither is kept

#### Scenario: Too large before sending

- **WHEN** a file of 52428801 bytes is chosen
- **THEN** the zone is in `error` with the message for a file above the limit, and no request is made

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
