## MODIFIED Requirements

### Requirement: Version row

The design system SHALL provide `VersionRow` `{ text, meta, current?, onRestore?, restoring?, disabled? }`, one version of a dashboard in the `list` dialog. It SHALL be a row 44 px high, `space-3` at its sides and `space-2` above and below, its parts `space-2` apart and centred vertically. A 1 px `border-default` line SHALL be drawn on top of every row except the first in its group. The parts, left to right:

- the `text`, in `body` and `text-default`, taking the free width, on one line and ending with "…" when it does not fit (it SHALL NOT wrap, so the rows stay the same height). When it is cut, its full text is the tooltip, shown as `tooltip` defines it, on hover of the row and when focus is inside the row (the "Restore" button); a text that fits has no tooltip;
- the `meta`, in `label` and `text-subtle`, never truncated;
- at the right, a fixed-width area, the same width in every row: 84 px, the width of the Restore button (a named custom property). In it, right-aligned, there is either, when `current` is true, the word "Current" in `label` and `text-muted`, aligned to the right edge of the area with `space-2` of padding, or, when the row is not current and `onRestore` is given, a `ghost` `Button` of size `s` with the Lucide `undo-2` icon and the label "Restore", or, when the row is not current and has no `onRestore` (a holder below `edit`), nothing. The area keeps its width when it is empty, so the `meta` of every row ends at the same place, in one column, whatever the row has at the right.

`restoring` SHALL make the button read "Restoring…", without the `undo-2` icon, and be disabled; the button SHALL then be 78 px wide, so it fits the 84 px right area; `disabled` SHALL disable the button. Exactly one row of a list is current: the newest. `VersionRow` SHALL use the tokens of "The list dialog" and no literal.

The `meta` SHALL say who and when, "<actor> · HH:mm" (24-hour time in the viewer's time zone): the actor is "AI" for a version an AI request wrote (the reasons `generate` and `edit`), "You" for a version the viewer wrote, and otherwise the actor's label; a version with no actor shows only the time. The `text` SHALL be the version's `change` or `request` text, worded as the widget's History list words it (`history` in `messages.ts`), except for these two, which say what happened: a version whose `change` has `action` "undo" (a widget's Undo) reads `Undid "<field>"`, the field named as the History list names it ("Title" for `title`, "Sort" for `sort`, "Which change is good" for `polarity`, "Which change is good, <alias>" for `polarity:<alias>`), or `Undid the AI edit` when the `change` has no `field`; and a version made by the Restore button, a `revert`, reads "Restored the version from <date>, HH:mm", the date always written as a plain date ("Nov 15", with the year when it is not the current one, as the day label writes a date), never "Today" or "Yesterday", or "Restored an earlier version" when the list does not say which version it restored. An Undo never reads "Restored the version from …". The meta of an Undo is the actor's, like any other version's ("You · HH:mm" for the viewer's own): "AI" is only for the reasons `generate` and `edit`.

#### Scenario: The parts

- **WHEN** a `VersionRow` with `text` "Sorted “Revenue by country” largest first", `meta` "AI · 14:02" and `current` is rendered
- **THEN** the row is 44 px high, shows the text, the meta and "Current" in the 84 px right area, and has no button

#### Scenario: A row that can be restored

- **WHEN** a `VersionRow` has `onRestore` and is not current
- **THEN** a ghost `s` button "Restore" with the `undo-2` icon is at the right; pressing it calls `onRestore` once

#### Scenario: Restoring and disabled

- **WHEN** `restoring` is true, and when `disabled` is true
- **THEN** the button reads "Restoring…" without the `undo-2` icon, is 78 px wide (inside the 84 px area) and is disabled in the first case, and is disabled with its label "Restore" in the second

#### Scenario: A long name

- **WHEN** the `text` is longer than the room it has
- **THEN** it stays on one line and ends with "…", the row is still 44 px high, the `meta` is whole, and the tooltip with the full text appears on hover and when the "Restore" button of that row has focus

#### Scenario: The divider

- **WHEN** a group has three rows
- **THEN** the first has no line on top and the second and third have a 1 px `border-default` line on top

#### Scenario: Who and when

- **WHEN** versions are shown that an AI request wrote, that the viewer saved, that "Ana" saved, and one with no actor
- **THEN** their metas read "AI · 14:02", "You · 13:58", "Ana · 13:40" and "13:12"

#### Scenario: A restored version

- **WHEN** a version restores the one of Nov 15 at 14:02
- **THEN** its text reads "Restored the version from Nov 15, 14:02"

#### Scenario: Restored today

- **WHEN** a revert restored a version created today, Nov 21, at 14:02
- **THEN** the text reads "Restored the version from Nov 21, 14:02", not "Restored the version from Today, 14:02"

#### Scenario: An undo

- **WHEN** a version has the `change` `{ widgetId: "w1", action: "undo", field: "title" }`, and another has `{ widgetId: "w1", action: "undo" }`, both saved by the viewer at 14:02
- **THEN** their texts read `Undid "Title"` and `Undid the AI edit`, their metas read "You · 14:02", and neither reads "Restored the version from …"

#### Scenario: A restore without its version

- **WHEN** a `revert` version has no restored version in the list (it was written before the list said which)
- **THEN** its text reads "Restored an earlier version"

#### Scenario: A year that is not this one

- **WHEN** the restored version is from the year before
- **THEN** the text reads "Restored the version from Nov 15, 2025, 14:02"
