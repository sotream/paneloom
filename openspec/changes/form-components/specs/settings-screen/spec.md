## MODIFIED Requirements

### Requirement: Sample values and hidden columns

For an admin the screen SHALL have a switch "Send sample values to the model" (on from `includeSamples`), with the help "Up to 5 example values per column help the model, and they leave this machine if the model is remote." that applies at once (see "Settings that apply at once are switches" in `form-components`), and a textarea "Columns to hide" (one entry per line, from `redactColumns`; help "A column name hides it everywhere. Use table.column for one table. Hidden columns never send sample values.") in a form with a button "Save hidden columns". Toggling the switch SHALL call `PUT /api/v1/settings` with `{ includeSamples, redactColumns, categoryValues }` (the new value of the switch, the saved other values), show `role="status"` "Settings saved." and update the "Where your data goes" lines from the answer; on failure the switch goes back and `role="alert"` says "The setting was not saved. It is unchanged. Try again." (a `400`: "Some settings are not valid."). Saving the textarea SHALL call the same route with the saved switch values and `redactColumns` (lines trimmed, empty lines dropped, at most 100, each 1 to 128 characters; otherwise the field shows "Use up to 100 lines of 1 to 128 characters.", takes focus and no call is made) and show `role="status"` "Settings saved." and update the "Where your data goes" lines from the answer. A `400` shows `role="alert"` "Some settings are not valid." and others the generic message; the form keeps its values.

#### Scenario: Toggle

- **GIVEN** `includeSamples` is false and `redactColumns` is `["email"]`
- **WHEN** the admin turns the switch on
- **THEN** the call body is `{ includeSamples: true, redactColumns: ["email"], categoryValues: <saved> }`, "Settings saved." shows, and the line reads "Sample values: sent" after the answer says so

#### Scenario: Save hidden columns

- **WHEN** the admin types `email` and `leads.name` on two lines and presses "Save hidden columns"
- **THEN** the call body is `{ includeSamples: <saved>, redactColumns: ["email", "leads.name"], categoryValues: <saved> }` and "Settings saved." shows

#### Scenario: Validation

- **WHEN** a line of 129 characters is typed and "Save hidden columns" is pressed
- **THEN** the message "Use up to 100 lines of 1 to 128 characters." shows, focus is on the textarea and no `PUT` was made

#### Scenario: Failure keeps the form

- **GIVEN** the `PUT` of "Save hidden columns" answers `400`
- **THEN** the alert "Some settings are not valid." shows and the entered values stay
