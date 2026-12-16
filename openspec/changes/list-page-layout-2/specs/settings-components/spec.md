## REMOVED Requirements

### Requirement: SettingsRow layout

**Reason**: Its scenario "On the text line" no longer describes it after #1081; it is restated in parts that are each short, with the same words except where the frame changes them.

**Migration**: "SettingsRow layout in a frame" and the two requirements after it.

## ADDED Requirements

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

