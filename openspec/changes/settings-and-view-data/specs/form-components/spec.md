## MODIFIED Requirements

### Requirement: Settings that apply at once are switches

In Settings -> Data & privacy, for an admin, the rows "Sample values", "Category values" and "Row counts and data checks" SHALL be `SettingsRow`s with `control=switch` (`settings-components`) holding `Switch` components with their present help texts, and each SHALL apply at once: toggling one SHALL call `PUT /api/v1/settings` with `{ includeSamples, redactColumns, categoryValues, qualitySignals }` where the toggled value is the new one and the others are the last saved values (the saved list of hidden columns), and SHALL on `200` update the rows of "What goes to the model" from the answer. A successful save SHALL show nothing (no "Settings saved." Notice): the new switch state is the confirmation. The switch SHALL show the new state at once; on failure it SHALL go back to the saved state and its row SHALL show the error line of `SettingsRow` in place of its help ("The setting was not saved and is unchanged. Use the switch to try again."; a `400`: "The setting was not saved and is unchanged."), only in that row and with no Notice under the list. While the retry runs the line goes away. A toggle made while a save is in flight SHALL be ignored, and focus SHALL stay on the switch. The "Columns to hide" textarea and "Save hidden columns" are gone: the hidden columns are set with the "Hide from model" switch of View data (`source-screens`) and shown read-only in Data & privacy. The General tab's theme choice (three values, kept in the browser) SHALL stay a `SegmentedControl` in a `SettingsRow`, and the currency of a source SHALL stay a select that saves at once. A non-admin SHALL see "Sent" or "Not sent" in place of the switches. Turning a switch ON while the configured model is remote asks for confirmation first (see `settings-screen`, "Turning a privacy switch on with a remote model asks first"); turning it off, or on with a local model, applies at once. No screen SHALL use `Checkbox` afterwards; the frontend `Checkbox` stays exported for forms.

#### Scenario: Toggle sample values

- **GIVEN** `includeSamples` is false and the saved hidden columns are `["email"]`
- **WHEN** the admin turns the "Sample values" switch on
- **THEN** the call is `PUT /api/v1/settings` with `{ includeSamples: true, redactColumns: ["email"], categoryValues: <saved>, qualitySignals: <saved> }`, the switch is on, no "Settings saved." shows, and the row "Sample values" reads as on after the answer

#### Scenario: The textarea is not sent by a switch

- **GIVEN** the saved hidden columns are `["email"]`
- **WHEN** a switch is toggled
- **THEN** the body's `redactColumns` is `["email"]`, and there is no textarea in the tab

#### Scenario: Failure

- **GIVEN** the `PUT` answers `500`
- **WHEN** the switch is toggled
- **THEN** the switch is back off, its row shows "The setting was not saved and is unchanged. Use the switch to try again." in place of its help, no Notice shows, and focus is still on the switch

#### Scenario: A toggle during a save

- **WHEN** the switch is toggled twice before the first answer
- **THEN** one request was sent

#### Scenario: Hidden columns keep a button

- **WHEN** an admin opens Data & privacy
- **THEN** there is no button "Save hidden columns" and no field for the list; the row "Hidden columns" is read-only
