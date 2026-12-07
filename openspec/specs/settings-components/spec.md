# settings-components Specification

## Purpose
TBD - created by archiving change settings-and-view-data. Update Purpose after archive.

## Requirements

### Requirement: SettingsRow layout

The design system SHALL export `SettingsRow` (Figma 773:7924) with `control` (`switch`, `status`, `value`, `segmented`), `label`, `help`, `error`. The control is first, in a fixed 88 px column, centred on the first line of the label; label and help are 16 px to its right; a `segmented` control sits under the help. Paddings are 16 px vertical and 12 px horizontal. Narrow screens keep the layout: it does not stack.

#### Scenario: The layout

- **WHEN** a `SettingsRow` with `control=switch`, a label and a help is rendered at 1200 px and at 320 px
- **THEN** the switch is in an 88 px column, centred on the first line of the label, the text is 16 px to its right, the paddings are 16 px and 12 px, and at 320 px the row has not stacked

#### Scenario: A segmented control

- **WHEN** a `SettingsRow` with `control=segmented` is rendered
- **THEN** the 88 px column is empty and the segmented control is under the help

### Requirement: SettingsRow hover and click

A row with `control=switch` SHALL have a hover (`surface-hover`, `radius-widget`) and a click anywhere on the row SHALL toggle it (a click on a link inside the help does not). Its accessible name is the label and its description the help or the error. A row with `control=status` (text such as "Always sent", "Never sent", "Sent", "Not sent") or `control=value` (such as "2 columns") has no hover and nothing in it is clickable.

#### Scenario: Hover and click

- **WHEN** the pointer is over a switch row and the row (not the switch) is clicked
- **THEN** the row has the `surface-hover` fill and `radius-widget`, and the switch toggles; a status row and a value row have no hover and a click does nothing

### Requirement: SettingsRow error line

With `error` the line SHALL replace the help: the `circle-alert` icon (16 px, `status-error`) and the text in `status-error`, as in `FormField`. The line SHALL be `role="alert"` (unlike `FormField`'s, because a failed save appears after the person has acted and focus stays on the switch).

#### Scenario: The error line

- **WHEN** a switch row is given an `error`
- **THEN** the line with the `circle-alert` icon in `status-error` is in place of the help, has `role="alert"`, and the help is not in the DOM

### Requirement: ColumnRow cells

The design system SHALL export `ColumnRow` (Figma 773:8905) for a row of the View data table, with `admin`, `hidden`, `hiddenBy` (`setting` or `pattern`), `showSamples`, `error` (variants `admin=true|false`, `state=default|error`). Cells in order: the name; "Hide from model" (a `Switch` for an admin; for others "Hidden" or "Always hidden" on a hidden row only); the type, mono, `text-muted`; with `showSamples`, the samples or the hidden text. Widths: #854.

#### Scenario: The cells

- **WHEN** a `ColumnRow` is rendered with `showSamples`
- **THEN** the cells are the name, the switch (admin), the type in mono and `text-muted`, and the samples, in that order

### Requirement: ColumnRow hidden state

A hidden `ColumnRow` SHALL have a muted name. The row has no hover and a click on it toggles nothing.

#### Scenario: Admin, hidden

- **WHEN** a `ColumnRow` with `admin` and `hidden` is rendered
- **THEN** the name is muted, the switch is on and the sample cell reads "Hidden"

#### Scenario: Not an admin

- **WHEN** it is rendered without `admin`, hidden by `setting` and then by `pattern`
- **THEN** the cell reads "Hidden" and then "Always hidden", and an unhidden row has an empty cell

### Requirement: ColumnRow error row

With `error` a second row with `colspan` over all columns SHALL follow the `ColumnRow`, starting at the column name, with the error line of `SettingsRow` (variant `admin=true, state=error`). It works with or without the sample values cell.

#### Scenario: The error row

- **WHEN** a `ColumnRow` is rendered with `error`, with and without `showSamples`
- **THEN** a second row spans all columns under it, starting at the column name, with the circle-alert error line

### Requirement: TokenRow

The design system SHALL export `TokenRow` (Figma 773:8505) for a row of the access tokens table: the cells Name (with "Created <date>" under it), Role, Expires, Last used and the ghost size `s` button "Revoke" with the Lucide `ban` icon (added to the icon set like the others if it is not there; it says "access closed", where `trash-2` would say deleted: a revoked token stays in the list) (column widths from #854). A revoked or expired token (`ended`) has every cell in `text-subtle` and no button.

#### Scenario: Live and ended

- **WHEN** a `TokenRow` is rendered live and with `ended`
- **THEN** the live one has the "Revoke" button and normal text colours, the ended one has none and every cell is `text-subtle`
