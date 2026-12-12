# category-values Specification

## Purpose
TBD - created by archiving change default-samples-for-naming-columns. Update Purpose after archive.

## Requirements

### Requirement: Category values

Introspection SHALL, when the setting `categoryValues` is on, read the distinct non-null values of every column that is of logical type `text`, is not redacted, does not match the personal-data list of the design, and has at most 20 distinct values among the first 10 000 non-null rows of the table, none longer than 64 characters, and SHALL give the column `values` with them. A column with more than 20 distinct values or any longer value SHALL get no `values`. The read SHALL be one read-only query per column in the transaction of the introspection, with a timeout of 5 seconds per column, and the values SHALL NOT be logged or stored in the application database. With the setting off, no such query SHALL run.

#### Scenario: A category column

- **WHEN** a text column holds the three values `cpu_percent`, `memory_percent` and `disk_percent`
- **THEN** introspection gives it `values` with exactly those three, with `includeSamples` off

#### Scenario: Too many values

- **WHEN** a text column has 21 distinct values
- **THEN** it gets no `values`

#### Scenario: A long value

- **WHEN** a text column holds a value of 65 characters
- **THEN** it gets no `values`

#### Scenario: Not a text column

- **WHEN** a column is a number, a date, a boolean or a uuid
- **THEN** it gets no `values`

### Requirement: Exclusions

A column in `redactColumns`, a column the default redaction pattern matches, and a column whose name matches the personal-data list SHALL get no `values`, whatever the setting. The first two SHALL stay `redacted`.

#### Scenario: A hidden column

- **WHEN** `status` is in `redactColumns`
- **THEN** it has `redacted: true` and no `values`

#### Scenario: A personal-looking name

- **WHEN** a column is named `email`, `first_name` or `phone` and holds three distinct values
- **THEN** it gets no `values`

### Requirement: The setting

`categoryValues` SHALL be a stored boolean setting, `true` by default, returned by the settings route to every role and changed by an `admin` with the same route as `includeSamples` and `redactColumns`. Turning it off SHALL stop any category value from reaching the model for every source, and SHALL NOT change `includeSamples`.

#### Scenario: Default

- **WHEN** an installation is new, or was upgraded
- **THEN** `categoryValues` is `true`

#### Scenario: Off

- **WHEN** an admin turns it off
- **THEN** no introspection reads category values and no prompt carries `values`

#### Scenario: Only an admin changes it

- **WHEN** an editor or a viewer sends a change
- **THEN** the answer is `403`, as for the other settings

### Requirement: What Settings says

The Settings screen SHALL list under "Where your data goes" the line "Category values: sent" or "Category values: not sent" and the sentence "The distinct values of columns that hold at most 20 short values, such as a status. Never from hidden columns or columns that look personal, except city names (below).", and, directly under it, the line "City names: sent" or "City names: not sent" (the same as "Category values": it follows the setting) with the sentence "The values of a column named city, only to suggest that two spellings are the same place, in a separate small request. You confirm every merge." (for review by the designer) An admin SHALL have a switch "Send category values" with the first sentence as its help (the switch also governs city names; there is no second switch). The egress description of the model provider SHALL report `categoryValues` with the other categories.

#### Scenario: On

- **WHEN** the setting is on
- **THEN** the line reads "Category values: sent" with the sentence

#### Scenario: Off

- **WHEN** an admin turns the switch off and saves
- **THEN** the line reads "Category values: not sent"

#### Scenario: A viewer

- **WHEN** a viewer opens Settings
- **THEN** the line is shown and there is no switch

#### Scenario: City names follow the setting

- **WHEN** the setting is on, then an admin turns it off and saves
- **THEN** the line "City names: sent" reads "City names: not sent" with it, and no synonym request is sent (`value-synonyms`)

### Requirement: What the prompt carries

The data block of the prompt SHALL carry `values` (at most 20 strings of at most 64 characters) for a column that has them, whether or not `includeSamples` is on. A column with `values` SHALL NOT also carry `samples`. A column without `values` SHALL carry `samples` only when `includeSamples` is on, as today. A redacted column SHALL carry neither.

#### Scenario: Samples off

- **WHEN** `includeSamples` is off and a column has `values`
- **THEN** the prompt block of that column has `values` and no `samples`

#### Scenario: Samples on

- **WHEN** `includeSamples` is on and a column has `values`
- **THEN** it has `values` and no `samples`; a column without `values` has up to five `samples`

#### Scenario: Both sources

- **WHEN** the source is a CSV upload
- **THEN** the same columns qualify by the same rules
