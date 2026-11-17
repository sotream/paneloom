## MODIFIED Requirements

### Requirement: The connection and token forms use the form components

The Connect PostgreSQL form, the Upload CSV form and the token form of Settings -> Access tokens SHALL be built from `FormField` with `TextField`, `PasswordField`, a native select or textarea (below) and, for the file, `FileDrop`; `src/ui` SHALL export the thin wrappers the screens use, and screens SHALL import only from `src/ui`. In the Connect form "Name" (required), "Host", "Port", "Database" and "User" (required) and "Password" (required, a `PasswordField` with `autoComplete="off"` and `noun` "password", so the names are "Show password" and "Hide password") are fields, and "Schema" (optional) and "CA certificate" (optional, a `TextArea` in a monospace face, shown only while "SSL mode" is "Default" or "Verify full") are fields inside the collapsed "Advanced" section; "SSL mode" is a native select with a value always (its options are in `source-screens`), and the currency select stays a `FormField` with its hint (the content of the form is in `source-screens`). In the token form "Token name" (required) is a `TextField`, and "Role" and "Expires" are native selects with a value always, so they are neither required nor optional. The sign-in field "Access token" SHALL be a `PasswordField` with `autoComplete="off"` and `noun` "token", and the sign-in button keeps its present behaviour. `SelectInput` and `TextArea` SHALL render their native `select` and `textarea` inside `FormField` with the same border, radius, fill, focus ring and error state as `TextField` through the class `pl-field-native` (CSS only); a design-system `Select` and `TextArea` come with the designer's later components. The messages are: Name empty "Enter a name for this source."; Host empty "Enter the host name or IP address of the database server."; Database empty "Enter the name of the database."; User empty "Enter the database user."; Password empty "Enter the password of this user."; Token name empty "Enter a name for the token, so you can tell it apart later."; CA certificate wrong "Paste the certificate in PEM format, starting with -----BEGIN CERTIFICATE-----. It must be smaller than 512 KB."; File missing "Choose a CSV file to upload." The password SHALL be cleared after a failed submit and SHALL never be in the DOM outside its input. The CA certificate is not a secret and keeps its value after a failure, but SHALL NOT be written to a log, a message or an attribute by the app.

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
- **THEN** the textboxes "Schema (optional)" and "CA certificate (optional)" exist, "Name", "Host", "Port", "Database", "User" and "Password" have `aria-required="true"`, and none of the labels has an asterisk

#### Scenario: The CA certificate field

- **WHEN** the Connect form is open with "Advanced" open and SSL mode "Default"
- **THEN** "CA certificate (optional)" is a `textarea` inside `pl-field-native` styling with a monospace face, labelled and described by its hint, and it is not in the document while SSL mode is "Encrypt without verifying" or "Disable"
