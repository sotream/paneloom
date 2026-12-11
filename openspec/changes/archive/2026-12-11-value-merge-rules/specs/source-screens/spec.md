## MODIFIED Requirements

### Requirement: Data overview

`#/sources/<id>` SHALL load `GET /api/v1/sources/<id>`, `GET /api/v1/sources/<id>/schema` and `GET /api/v1/settings` and show the heading with the source name, a "Back to sources" link, and the tables of the source. Page layout and table column widths follow #855 and #854 (`app-navigation`, `data-table`); this requirement does not set them.

- **Table headings.** A CSV source has one table and SHALL show no heading above it (the table keeps a visually hidden name for assistive technology). Every other source (PostgreSQL and MySQL alike) SHALL show one heading per table with the table's name, and SHALL mark a `view` with the plain word "view" after the name, in `text-subtle` at the heading's size (not a `Badge`: it is a fact about the table, not a state); a `table` has no mark.
- **Columns.** Each table SHALL have the columns "Column", "Hide from model", "Type" and, only while sample values are shown, "Sample values", in this order, with one `ColumnRow` (`settings-components`) per column. The "Nullable" column and any "not null" marker SHALL NOT exist (the model still gets `nullable`; CSV tables have no `NOT NULL` and Postgres views are always nullable, so the schema says nothing there). "Type" is the logical type (`number`, `text`, `boolean`, `date`, `timestamp`, `other`) in the mono style, `text-muted`.
- **Hide from model, admin.** For an `admin` the second column is headed "Hide from model" and each row has a `Switch` (accessible name "Hide <column> from model"): on means the column is hidden from the model. Toggling it SHALL call `PUT /api/v1/settings` as "Hiding a column from View data" below says. A click on the row outside the switch toggles nothing, and a `ColumnRow` has no hover.
- **Hide from model, editor and viewer.** The column is headed "Hidden from model", there is no switch, and only a hidden row shows a label, "Hidden".
- **A hidden row** has a muted column name and, in place of its sample values, the word "Hidden".
- **Hidden by the built-in pattern** (`hiddenBy` `pattern`, always on): an admin sees the switch on and disabled; an editor or viewer sees the label "Always hidden". The reason "Always hidden: the name looks like a password, token or card number." shows in the "Sample values" cell; while sample values are off it shows in a `Tooltip` on the label (on the disabled switch's wrapper for an admin, which also describes the switch for assistive technology).
- **Show sample values.** A compact `Switch` "Show sample values" (default off) SHALL sit above the tables for an `admin` and an `editor`, and SHALL NOT be shown to a `viewer`. It requests the schema again with `samples=3` and adds the column "Sample values" with up to 3 values (long text cut at 40 characters with an ellipsis), written with `, ` between them, except that a value with white space at either end, a run of two or more white-space characters, or a non-breaking space SHALL be shown in quotes in the monospace style (`\"Kyiv \"`, so that `"Kyiv ", kyiv, lviv` no longer reads as a typo) and every other value as before; with it off the request carries no `samples` parameter. When `includeSamples` of `GET /api/v1/settings` is false it SHALL be off and disabled, with a hint beside it: for an admin "Turn on Sample values in Data & privacy to see them here." ("Data & privacy" is a link to `#/settings/data-privacy`), for an editor "Sample values are off on this server. An admin can turn them on in Data & privacy." The old text "Shown to editors and administrators, and only while "Send sample values" is on in Settings; hidden columns never show values." is gone.
- If `truncated` is true the note "The list is cut: the source has more tables than are shown." SHALL show. A `404 source_not_found` shows the screen of `app-navigation` "The not-found screens" for a source: the heading "Can’t open this source" and the button "Go to sources"; a `502` shows `role="alert"` "The data source could not be reached." with "Try again".

**Hiding a column from View data.** Turning a switch on SHALL call `PUT /api/v1/settings` with the saved `{ includeSamples, categoryValues, qualitySignals }` and `redactColumns` extended with `<table>.<column>` (unless already in it); turning it off SHALL send `redactColumns` without the entries `<column>`, `<table>.<column>` and `*.<column>`. The switch shows its new state at once. On `200` the schema is requested again (with the same `samples`) and the row takes its state from it. On failure the switch goes back and a second row with `colspan` over all columns, starting at the column name, runs under the failed row with the error line of `SettingsRow` (circle-alert, `status-error`): "The setting was not saved and is unchanged. Use the switch to try again." (a `400`: "The setting was not saved and is unchanged."); it works with or without the "Sample values" column. While the retry runs the line goes away; on success nothing shows. A toggle made while a save is in flight is ignored. No call writes to the source: the list is a Paneloom setting.

#### Scenario: Tables

- **GIVEN** the schema answer is `SCHEMA` for a CSV source and an admin
- **WHEN** `go("#/sources/s1")`
- **THEN** the heading "CRM" shows, there is no heading above the table, the header reads "Column", "Hide from model", "Type", the rows `id` `number` and `stage` `text` show with a switch each, there is no "Nullable" column, and the schema call had no `samples` parameter

#### Scenario: Samples

- **GIVEN** `includeSamples` is true
- **WHEN** the user ticks "Show sample values"
- **THEN** a call with `samples=3` is made and the column "Sample values" appears with the values of the answer

#### Scenario: Samples are off in Settings

- **GIVEN** `includeSamples` is false
- **THEN** "Show sample values" is off and disabled, an admin reads "Turn on Sample values in Data & privacy to see them here." with a link, an editor reads "Sample values are off on this server. An admin can turn them on in Data & privacy.", and a viewer sees no switch and no hint

#### Scenario: A viewer

- **GIVEN** a `viewer` session and a schema with `email` hidden by the setting
- **WHEN** `go("#/sources/s1")`
- **THEN** the tables show with the header "Hidden from model", no switch and no "Show sample values" switch, and only the `email` row has the label "Hidden"

#### Scenario: Hide a column

- **GIVEN** an admin and `redactColumns` `[]`
- **WHEN** the admin turns the switch of `leads.email` on
- **THEN** the call body has `redactColumns: ["leads.email"]`, the schema is requested again, and the row has a muted name and "Hidden" in place of its sample values

#### Scenario: Show a column again

- **GIVEN** `redactColumns` is `["email", "leads.email"]`
- **WHEN** the admin turns the switch of `leads.email` off
- **THEN** the call body has `redactColumns: []`

#### Scenario: A click on the row

- **WHEN** an admin clicks the name or a sample value of a row
- **THEN** no call is made and the switch does not change

#### Scenario: Hidden by the pattern

- **GIVEN** a column `card_type` that the built-in pattern hides
- **THEN** an admin sees its switch on and disabled, an editor sees "Always hidden", and with sample values shown the cell reads "Always hidden: the name looks like a password, token or card number."; with them off the same text is in a tooltip on the label

#### Scenario: A failed save

- **GIVEN** the `PUT` answers `500`
- **WHEN** an admin turns the switch of `country` on
- **THEN** the switch is back off and a second row under it, starting at the column name, reads "The setting was not saved and is unchanged. Use the switch to try again." with the circle-alert icon, with or without the sample values column

#### Scenario: PostgreSQL headings

- **GIVEN** a PostgreSQL source with the table `orders` and the view `orders_daily`
- **THEN** a heading "orders" and a heading "orders_daily" followed by "view" in `text-subtle` show, and the `orders` heading has no mark

#### Scenario: MySQL headings

- **GIVEN** a MySQL source with the table `orders`
- **THEN** it shows the heading "orders" as a PostgreSQL source does

#### Scenario: Unreachable

- **GIVEN** the schema answers `502`
- **THEN** the alert "The data source could not be reached." and "Try again" are shown

#### Scenario: A value with a trailing space

- **GIVEN** `includeSamples` is true and the samples of `city` are `Kyiv `, `kyiv` and `lviv`
- **WHEN** the column "Sample values" shows them
- **THEN** the first is in quotes in the monospace style (`"Kyiv "`), the others are plain, and the cell does not read `Kyiv , kyiv, lviv`


## ADDED Requirements

### Requirement: The Value rules list

`#/sources/<id>` SHALL show, under the tables and only when the source has at least one rule, a section “Value rules” that lists every rule of `GET /api/v1/sources/<id>/value-rules`, grouped by column (the table and column name as the heading of a group; for a CSV source the column name only), each rule as one row: its name in `label`, its spellings (`"Kyiv "` in the monospace style for an invisible difference, at most 5, then “and <k> more”) with their row counts, and, for an `editor` or an `admin`, `Edit name` (the field “Name shown on charts” inside the row with `Cancel` and `Save`, a `PATCH`) and `Remove` (a `DELETE`, no confirmation, as the change is also in Activity and the finding comes back; the row goes at once and returns with an error line of `SettingsRow` when the call fails). A rule with `active: false` SHALL be greyed (`text-muted`), marked “column not in the file” (CSV) or “column not in the source”, and have `Remove` only. A viewer SHALL see the list with no button. A link “Show” of a Choices row opens this page scrolled to the column's group. The section is a Paneloom setting: no call writes to the source.

#### Scenario: Two columns

- **GIVEN** one rule on `city` and two on `status`
- **THEN** two groups, `city` with one row and `status` with two, each row with its spellings and counts, and `Edit name` and `Remove` for an editor

#### Scenario: A rule whose column is gone

- **GIVEN** a rule on `city` and a file with no `city`
- **THEN** the row is greyed, reads “column not in the file”, and has `Remove` only

#### Scenario: Remove

- **WHEN** an editor presses `Remove`
- **THEN** a `DELETE` is sent, the row is gone, and the widgets that used the rule change on their next run

#### Scenario: No rule

- **WHEN** the source has no rule
- **THEN** the section is not shown

#### Scenario: A viewer

- **WHEN** a viewer opens the source page
- **THEN** the list shows and no `Edit name` or `Remove` does
