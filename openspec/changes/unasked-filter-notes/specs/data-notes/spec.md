## ADDED Requirements

### Requirement: The note for rows that are not counted

A widget whose result has `notCounted` SHALL show one note: "<rows> of <total> rows are not counted", then " · data until <until>", " · data from <from>" or " · data <from> – <until>" when those dates are there, then " · only rows where <condition>", the conditions joined with " and " in the words of the empty widget's title. Digits are grouped and dates are written as in the partial note. For one row it reads "is not counted".

#### Scenario: Without VAT

- **WHEN** 948 of 3,044 rows are left out by `vat_included` `eq` false and the rest end on 31 August
- **THEN** the note reads "948 of 3,044 rows are not counted · data until 31 Aug · only rows where vat included is false"

#### Scenario: All dates stay

- **WHEN** the rows that stay have the dates of the whole table
- **THEN** the note has no date part

### Requirement: The place of the not-counted note

The not-counted note SHALL stand before every other note of a chart or table, the partial note included, and outside the limit of two data-quality notes. On a `KpiCard` it belongs to the notes about rows left out. When the partial note of the same widget gives the same date, the not-counted note SHALL leave its date part out. Everyone who can open the dashboard sees it.

#### Scenario: With two other notes

- **WHEN** a bar chart has a not-counted fact, a missing fact and a repeats fact
- **THEN** all three notes show, the not-counted one first

#### Scenario: A viewer

- **WHEN** a viewer opens the dashboard a week later
- **THEN** the note is on the widget
