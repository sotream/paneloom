## MODIFIED Requirements

### Requirement: The list dialog

`Dialog` with `type="list"` SHALL be a dialog that shows a list the person can read and act on, used by Version history only. It SHALL be 480 px wide (the width of `connect`, never wider than the scrim's content box, so on a phone it is full width with 16 px margins), `role="dialog"`, `aria-modal="true"`, named by its title (`aria-labelledby`), with a header (the title "Version history" and the "Close" `IconButton`, the only button named "Close") and no footer. `onClose` is required. Escape and a click on the scrim SHALL close it (it has no `dirty` state), and the initial focus SHALL be on the "Close" button, which SHALL NOT open its tooltip (see `tooltip`, "A dialog’s focus moves do not open a tooltip"). Everything between the header and the bottom of the box SHALL be one `DialogBody` with a maximum height of 372 px (a named custom property in `dialog.css`: the number has no token); the body SHALL scroll when its content is taller, and the box SHALL never scroll as a whole ("Dialog shell"). Because there is no footer, no line is drawn at the end of the body.

The body SHALL hold, top to bottom, `space-4` apart: an optional `Notice` (see "Restore"), then one group per day. A group SHALL be a column with `space-1` between its parts: the day label, then the rows. The day label SHALL be in the `label` text style in `text-subtle`: "Today", "Yesterday", then the date as "15 Nov" (the day, then the English short month), with the year ("15 Nov 2025") when the year is not the current one; the day is the day of the version's time in the viewer's time zone, the same zone as the time in the row's meta. The rows SHALL be on `surface-sunken` with `radius-control`, with `space-1` (4 px) padding above the first row and below the last. The groups SHALL be `space-4` apart. Days SHALL be newest first and the rows inside a day newest first. While the list loads the body SHALL show the `Skeleton`, and when it cannot be loaded the error `Notice` "The history could not be loaded." (both as today), with no rows.

Restore SHALL have no confirmation step. A restore is a request that writes a new version, so the state before it stays one click away in the same list. Pressing "Restore" SHALL send the restore of that version (`POST /dashboards/:id/revert`). While it runs, the button of that row SHALL read "Restoring…" and be disabled, every other "Restore" SHALL be disabled, the dialog SHALL stay open, and Escape and the scrim SHALL still close it (the request is not cancelled by closing). When it succeeds, the dialog SHALL show the list again with the new version as the current row at the top (or in place of the restore row that was there, see below), and the dashboard behind the dialog SHALL show the restored version. The list SHALL keep its scroll position: the rows the person was looking at stay where they are on screen (the body is not scrolled to the top, and a row added above does not push them away), and the body SHALL NOT scroll at all when it was at the top. Focus SHALL move to the "Close" button, because the button that was pressed is gone. When it fails, the first block of the `DialogBody`, above the list, SHALL be an error `Notice` with the title "Couldn’t restore this version" and the message "The dashboard wasn’t changed. Check your connection and try again." (U+2019); the list and the other rows SHALL stay usable, and the `Notice` SHALL be removed when the next restore starts. A dashboard always has at least one version (`dashboard-versions`), so there is no empty state. With one version the list has only its row, the current one, and no "Restore".

The row of the version that was restored SHALL show the text "Restored" where its "Restore" button was (see "Version row"), and a restore of that version SHALL NOT be possible again. "Restored" SHALL be drawn from the server's answer, not from the dialog's memory: the versions list says it (`restoredUnchanged`, see `dashboard-versions`), so it is still there when the dialog is closed and opened again, and after a reload. It SHALL turn back into the "Restore" button as soon as the dashboard has changed in any way: a new version (a save, an edit, an AI turn, a restore of another version that does not replace this restore row), and also a change that adds no version, such as moving or resizing a widget, which saves the layout into the current version (issue 922). The list SHALL be read again whenever the dialog opens, so it shows the state of that moment. Several restores in a row SHALL leave one restore row at the top: when the dashboard has not changed since the last restore, a restore of another version replaces the restore row at the top (`dashboards-api`, "Versions and revert") instead of adding one, so the list shows one "Restored the version from …" row, for the version restored last, and "Restored" on the row of that version only. Any other new version in between, and any change of the dashboard in between, makes the next restore add a new row as before.

A person who holds less than `edit` on the dashboard (`access.level` of the dashboard view is `view`) SHALL see the list with no "Restore" button in any row; the "Current" and "Restored" words stay, and the right area of every row keeps its 84 px, empty where there is no "Restore". `POST /dashboards/:id/revert` needs `edit` on the dashboard (`dashboards-api`, "Versions and revert"; `resource-access`), so "edit" is the level this rule uses.

In the light and the dark theme the dialog SHALL use tokens only: `surface-popover`, `surface-sunken`, `border-default`, `border-strong`, `text-default`, `text-muted`, `text-subtle`, `icon-muted`, `space-*` and `radius-*`, with no colour, length or radius literal except the named custom properties (the 372 px, the 84 px right area of a row).

#### Scenario: A single version (state A)

- **GIVEN** a dashboard with one version
- **WHEN** Version history opens
- **THEN** a `dialog` named "Version history" 480 px wide (158 px high in the designer's frame) shows one group "Today" with one row that has the word "Current" and no "Restore", there is no footer and no empty state, and focus is on "Close"

#### Scenario: Many days (state B)

- **GIVEN** versions on today, yesterday, 15 Nov and a day of an earlier year
- **WHEN** Version history opens
- **THEN** the groups are labelled "Today", "Yesterday", "15 Nov" and the date with the year ("15 Nov 2025"), newest first, the rows inside each day newest first, `space-4` apart, the first row of the first group is the current one, every other row has "Restore", the body is 372 px high and scrolls, the box does not scroll as a whole, and no line is drawn under the body

#### Scenario: Restoring (state C)

- **WHEN** the person presses "Restore" on a row and the request is still running
- **THEN** that row's button reads "Restoring…" and is disabled, every other "Restore" is disabled, the dialog is open, and Escape closes it

#### Scenario: A restore that works

- **WHEN** the restore succeeds
- **THEN** no confirmation was asked, the list shows a new current row at the top whose text reads "Restored the version from <date>, <HH:mm>", the buttons are enabled again, and the dashboard behind shows the restored version

#### Scenario: Restore failed (state D)

- **WHEN** the restore fails
- **THEN** the first block of the body is an error `Notice` "Couldn’t restore this version" with the message "The dashboard wasn’t changed. Check your connection and try again.", the list below it is unchanged and every "Restore" is enabled; when "Restore" is pressed again the `Notice` is gone while it runs

#### Scenario: A holder below edit

- **GIVEN** a person whose `access.level` on the dashboard is `view`
- **WHEN** Version history opens
- **THEN** the rows are listed with no "Restore" button, the current row still has "Current", and the right area of every row is still 84 px wide, so the `meta` of the current row and of the other rows ends at the same place, in one column

#### Scenario: A phone

- **WHEN** the viewport is 375 px wide
- **THEN** the box is 343 px wide, nothing scrolls horizontally, and every row keeps its text to two lines at most, with the meta and "Restore" whole on the first line

#### Scenario: Both themes

- **WHEN** the dialog is rendered in the light theme (states A to D: Figma nodes 575:15023, 575:15040, 575:15057, 575:15074) and in the dark theme (577:17405, 577:17474, 577:17593, 577:17676)
- **THEN** it uses only the tokens above in both, and its stylesheets have no colour literal

#### Scenario: Restored takes the place of the button

- **GIVEN** a list with rows for versions 5 (current), 4, 3 and 2
- **WHEN** the person presses "Restore" on version 3 and the restore succeeds
- **THEN** a new current row "Restored the version from <date>, HH:mm" is at the top, the row of version 3 reads "Restored" in `label` and `text-muted` in the 84 px right area where the button was (the same look and place as "Current"), the rows of versions 4 and 2 keep their "Restore" buttons, and "Current" is on the top row only

#### Scenario: The list keeps its place

- **GIVEN** the list is scrolled so that the row of version 3 is in view
- **WHEN** the restore of version 3 succeeds
- **THEN** the body is not scrolled to the top, the row of version 3 is on screen where it was, and it has "Restored" in place of its button

#### Scenario: Focus goes to Close

- **WHEN** the restore succeeds and the pressed button is gone
- **THEN** focus is on the "Close" button, and not on the page behind the dialog

#### Scenario: Restored after reopening

- **GIVEN** version 3 was restored and the dashboard has not changed since
- **WHEN** the person closes Version history and opens it again, or reloads the page and opens it
- **THEN** the row of version 3 still reads "Restored", with no "Restore" button

#### Scenario: Any change brings the button back

- **GIVEN** version 3 was restored and its row reads "Restored"
- **WHEN** the dashboard changes in any way (a widget is edited, a widget is moved or resized, an AI turn is applied) and Version history is opened
- **THEN** the row of version 3 has the "Restore" button again

#### Scenario: Several restores in a row

- **GIVEN** version 3 was restored and the dashboard has not changed
- **WHEN** the person restores version 2
- **THEN** the list has one restore row at the top, "Restored the version from <date of version 2>, HH:mm", the row of the first restore is gone, the row of version 2 reads "Restored", and the row of version 3 has the "Restore" button again

#### Scenario: Another version in between

- **GIVEN** version 3 was restored, then a widget was edited (a new version)
- **WHEN** the person restores version 2
- **THEN** a new restore row is added at the top and the earlier restore row stays

#### Scenario: A holder below edit sees Restored

- **GIVEN** a person whose `access.level` is `view`, and a dashboard whose current version restored version 3 and has not changed
- **WHEN** Version history opens
- **THEN** the row of version 3 reads "Restored", no row has a button, and the right areas are 84 px wide

### Requirement: Version row

The design system SHALL provide `VersionRow` `{ text, meta, current?, restored?, onRestore?, restoring?, disabled? }`, one version of a dashboard in the `list` dialog. It SHALL be a row at least 44 px high, `space-3` at its sides and 12 px (`space-3`) above and below, the same for one line and for two, its parts `space-2` apart. The meta and the right area SHALL stay on the first line of the text and be centred on it, so in a row of two lines they are at the top. A 1 px `border-default` line SHALL be drawn on top of every row except the first in its group. The parts, left to right:

- the `text`, in `body` and `text-default`, taking the free width, on up to two lines and ending with "…" when it does not fit in two (the row grows with its text: it is 44 px high for one line and 64 px for two; the designer’s decision of #921, which replaces the one line of 21 Nov). When it is still cut, its full text is the tooltip, shown as `tooltip` defines it (a long text wraps there), on hover of the row and when focus the person moved is inside the row (the "Restore" button); a text that fits has no tooltip;
- the `meta`, in `label` and `text-subtle`, never truncated and never wrapped;
- at the right, a fixed-width area, the same width in every row: 84 px, the width of the Restore button (a named custom property). In it, right-aligned, there is either, when `current` is true, the word "Current" in `label` and `text-muted`, aligned to the right edge of the area with `space-2` of padding, or, when `restored` is true and the row is not current, the word "Restored" in `label` and `text-muted`, with the same alignment, padding and 84 px area as "Current" (and no button, whatever `onRestore` is), or, when the row is not current, not restored and `onRestore` is given, a `ghost` `Button` of size `s` with the Lucide `undo-2` icon and the label "Restore", or, when the row is not current, not restored and has no `onRestore` (a holder below `edit`), nothing. The area keeps its width when it is empty, so the `meta` of every row ends at the same place, in one column, whatever the row has at the right.

`restoring` SHALL make the button read "Restoring…", without the `undo-2` icon, and be disabled; the button SHALL then be 78 px wide, so it fits the 84 px right area; `disabled` SHALL disable the button. Exactly one row of a list is current: the newest, and at most one row is restored (the version the restore row at the top restored; "Current" wins if both are set). The words are text, not controls. `VersionRow` SHALL use the tokens of "The list dialog" and no literal.

The `meta` SHALL say who and when, "<actor> · HH:mm" (24-hour time in the viewer's time zone): the actor is "AI" for a version an AI request wrote (the reasons `generate` and `edit`), "You" for a version the viewer wrote, and otherwise the actor's label; a version with no actor shows only the time. The `text` SHALL be the version's `change` or `request` text, worded as the widget's History list words it (`history` in `messages.ts`; for a request, what the person typed: see `widget-inspector`, "The history text of an AI refine"), except for these two, which say what happened: a version whose `change` has `action` "undo" (a widget's Undo) reads `Undid "<field>"`, the field named as the History list names it ("Title" for `title`, "Sort" for `sort`, "Which change is good" for `polarity`, "Which change is good, <alias>" for `polarity:<alias>`), or `Undid the AI edit` when the `change` has no `field`; and a version made by the Restore button, a `revert`, reads "Restored the version from <date>, HH:mm", the date always written as a plain date ("15 Nov", with the year when it is not the current one, as the day label writes a date: "15 Nov 2025"), never "Today" or "Yesterday", or "Restored an earlier version" when the list does not say which version it restored. An Undo never reads "Restored the version from …". The meta of an Undo is the actor's, like any other version's ("You · HH:mm" for the viewer's own): "AI" is only for the reasons `generate` and `edit`.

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
- **THEN** it takes up to two lines and ends with "…" when it needs more, the row grows to fit them (64 px for two lines, with the same 12 px above and below as a one-line row), the `meta` and the "Restore" button stay on the first line, the `meta` is whole, and the tooltip with the full text, wrapped, appears on hover and when the "Restore" button of that row has focus from the keyboard

#### Scenario: The divider

- **WHEN** a group has three rows
- **THEN** the first has no line on top and the second and third have a 1 px `border-default` line on top

#### Scenario: Who and when

- **WHEN** versions are shown that an AI request wrote, that the viewer saved, that "Ana" saved, and one with no actor
- **THEN** their metas read "AI · 14:02", "You · 13:58", "Ana · 13:40" and "13:12"

#### Scenario: A restored version

- **WHEN** a version restores the one of 15 Nov at 14:02
- **THEN** its text reads "Restored the version from 15 Nov, 14:02"

#### Scenario: Restored today

- **WHEN** a revert restored a version created today, 21 Nov, at 14:02
- **THEN** the text reads "Restored the version from 21 Nov, 14:02", not "Restored the version from Today, 14:02"

#### Scenario: An undo

- **WHEN** a version has the `change` `{ widgetId: "w1", action: "undo", field: "title" }`, and another has `{ widgetId: "w1", action: "undo" }`, both saved by the viewer at 14:02
- **THEN** their texts read `Undid "Title"` and `Undid the AI edit`, their metas read "You · 14:02", and neither reads "Restored the version from …"

#### Scenario: A restore without its version

- **WHEN** a `revert` version has no restored version in the list (it was written before the list said which)
- **THEN** its text reads "Restored an earlier version"

#### Scenario: A year that is not this one

- **WHEN** the restored version is from the year before
- **THEN** the text reads "Restored the version from 15 Nov 2025, 14:02"

#### Scenario: A restored row

- **WHEN** a `VersionRow` has `restored` and `onRestore`, and is not current
- **THEN** the word "Restored" is at the right in `label` and `text-muted`, aligned and padded as "Current", there is no button, the row is 44 px high and its `meta` ends at the same place as in the other rows
