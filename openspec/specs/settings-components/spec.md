# settings-components Specification

## Purpose
TBD - created by archiving change settings-and-view-data. Update Purpose after archive.

## Requirements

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

### Requirement: SettingsRow layout in a frame

The design system SHALL export `SettingsRow` (Figma 773:7924) with `control` (`switch`, `status`, `value`, `segmented`), `label`, `help`, `error`. All rows SHALL have 16 px vertical and 12 px horizontal paddings and sit inside the frame of `app-navigation` "Framed settings lists", with no negative margin: their first column starts inside the frame by the padding.

#### Scenario: In the frame

- **WHEN** a switch row and a segmented row are shown on a page with a 40 px inset
- **THEN** both rows are inside a frame whose left border is at 40 px, with a 1 px line under each row except the last; the switch is 12 px (the row padding) inside the border and its label 104 px further, and the segmented row's label is at the same inner edge

#### Scenario: The layout

- **WHEN** a `SettingsRow` with `control=switch`, a label and a help is rendered at 1200 px and at 320 px
- **THEN** the switch is in an 88 px column, centred on the first line of the label, the text is 16 px to its right, the paddings are 16 px and 12 px, and at 320 px the row has not stacked

### Requirement: SettingsRow columns and type

A row with a `switch`, `status` or `value` SHALL have that control first, in a fixed 88 px column, centred on the first line of the label, at the left of its column (not centred); label and help are 16 px to its right. A `segmented` row SHALL have no column: the label is first and the control sits under the help; its `SegmentedControl` uses `hideLabel`, so the word is not shown twice, and it is 352 px wide, the full width below that. Narrow screens keep the layout: it does not stack.

#### Scenario: Row look

- **WHEN** a `SettingsRow` with a label, a help and `control=switch` is rendered
- **THEN** the label is `body-strong`, the help and the error `label`, the switch is at the left of the 88 px column and a 1 px `border-default` line is under the row, as under every row except the last of the frame

#### Scenario: A segmented control

- **WHEN** a `SettingsRow` with `control=segmented` is rendered
- **THEN** there is no 88 px column, the label is first and the segmented control is under the help

### Requirement: SettingsRow keeps the control first

The column SHALL keep the control first and the label after it. Decision (designer, #528, 2026-12-07; Figma 775:8835, 773:7926). Why: the switch is found next to its label without crossing the row, and the fixed column keeps labels in line. Rejected: the control at the right (tried on 5 Dec; the eye travels across the whole row).

#### Scenario: Control first

- **WHEN** a `SettingsRow` with `control=switch` is rendered
- **THEN** the control comes before the label, in the same reading order as in Figma 773:7926

#### Scenario: Further Figma differences

- **WHEN** the rows are compared with Figma on the same issue (14:19)
- **THEN** the Theme word is shown once, the control is 352 px, text styles and the line under each row match, the switch is at the left of its column, and the `SegmentedControl` change stays decided in `frontend-components`
