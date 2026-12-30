# widget-inspector Specification

## Purpose
TBD - created by archiving change add-widget-inspector. Update Purpose after archive.

## Requirements

### Requirement: Tabs

`Tabs` SHALL follow the WAI-ARIA tabs pattern: `tablist`, `tab`, `tabpanel`, a panel labelled by its tab, a roving tabindex. ArrowLeft and ArrowRight SHALL move and activate, wrapping at the ends; Home and End SHALL go to the first and last tab.

The tabs SHALL sit in one row with no gap between them, and the row SHALL have a 1 px `border-default` line along its whole width. Each tab SHALL be 40 px high with `space-3` padding on all sides, square corners (radius 0) in its default, hover and selected states, and the label style `control`; its label SHALL be `text-muted` when unselected and `text-default` when selected or hovered. The row SHALL have one 2 px `accent-fill` indicator, drawn on top of the row's line (its bottom edge is the line's bottom edge; the bar reaches 1 px up into the tab), spanning the full width of the selected tab; the line SHALL still show under the other tabs. When the selection changes, the indicator SHALL slide to the new tab and take its width, position and width animating together over `motion-duration-base` with `motion-ease-standard` (no new token). A change of selection while it moves, including repeated ArrowLeft or ArrowRight presses, SHALL retarget it from its current position. It SHALL NOT animate on the first render. Under `prefers-reduced-motion` it SHALL NOT slide: it SHALL jump to the new tab and keep its colour fade over `motion-duration-fast`. A hovered tab SHALL have a `surface-hover` fill over its full height, with no radius, and a 2 px `border-strong` line on its bottom edge, drawn over the row's line (its bottom edge is the line's bottom edge, the place of the indicator); the label colour change stays. The hover line is for tabs that are not selected: a hovered selected tab SHALL show its fill and its accent indicator only, with no hover line. The hover line SHALL use the same transition as the colour (`motion-duration-hover`, `motion-ease-standard`, on its colour only) and SHALL NOT move or change size, so it is the same under `prefers-reduced-motion`. No new token.  In the inspector, the fill and the line follow each tab's own box. On a page, only the transient hover of the FIRST page tab (the tab that has no left padding and whose text starts on the page inset line) SHALL stick out to the left: its hover fill and, when it is not selected, its 2 px hover line start `space-3` (12 px) to the left of the inset line (28 px from the left edge at 1024 px and wider, 12 px from 640 to 1023 px) and end at the tab's right edge. This SHALL be an outset of the hover layer (a pseudo-element on the tab), not a negative margin and not a move of the tab: the first tab's box, its label, the row's 1 px line and the selected indicator stay on the inset line, and nothing else on the page moves. Below 640 px the tab list is a scroll box that clips what lies outside it, so there the first tab's hover keeps its own box and starts on the inset line (no outset). A focused tab (keyboard focus) SHALL have all four corners rounded with `radius-control` and the `focus-ring-surface` ring, drawn above its neighbours and outside the indicator. The styles SHALL use tokens only: no literal colour, and no `opacity` outside a keyframe. The keys, the roles and the ARIA attributes SHALL be the same as before.

#### Scenario: Wrap

- **WHEN** focus is on the last tab and ArrowRight is pressed
- **THEN** the first tab is selected and its panel is shown

#### Scenario: Home and End

- **WHEN** Home, then End, is pressed
- **THEN** the first, then the last tab is selected

#### Scenario: No gap and one line

- **WHEN** a `Tabs` with three items is drawn
- **THEN** the tabs touch each other, and one 1 px `border-default` line runs under the whole row

#### Scenario: Selected indicator over the line

- **WHEN** the second tab is selected
- **THEN** a 2 px `accent-fill` bar covers that tab's full width at the bottom of the row, over the line, and the other tabs show only the 1 px line

#### Scenario: Hover

- **WHEN** the pointer is over an unselected tab
- **THEN** the tab has the `surface-hover` fill over its full height (`#f0e7dc` in the light theme, `#2D2E32` in the dark theme), no radius, no indicator, and a 2 px `border-strong` line (`#beb0a2`, `#4A4B50`) on its bottom edge over the row's 1 px line, as wide as the tab
- **WHEN** it is over the selected tab
- **THEN** the tab has the fill and its 2 px `accent-fill` indicator, with no hover line (no `border-strong` pixel shows on it), and the row's line still shows under the other tabs

#### Scenario: Label colours

- **WHEN** a tab is unselected, hovered or selected
- **THEN** its label is `text-muted`, `text-default` and `text-default` respectively

#### Scenario: Focus rounds the corners

- **WHEN** a tab has keyboard focus
- **THEN** its four corners are rounded with `radius-control` and the focus ring is drawn around it; in every other state the corners are square

#### Scenario: Switching tabs

- **WHEN** the first tab is selected and the second is clicked
- **THEN** the one indicator slides from under the first tab to under the second over 200 ms (`motion-duration-base`, `motion-ease-standard`)

#### Scenario: Tabs of different widths

- **WHEN** the selection moves from a narrow tab to a wide one
- **THEN** the indicator's position and width animate together and end exactly under the wide tab's full width

#### Scenario: Rapid arrow presses retarget

- **WHEN** ArrowRight is pressed twice while the indicator is still moving
- **THEN** each press activates its tab at once, and the indicator retargets from where it is to the latest tab, without a jump back

#### Scenario: First render

- **WHEN** `Tabs` is first drawn with a tab selected
- **THEN** the indicator is already under that tab and nothing animates

#### Scenario: Reduced motion

- **WHEN** `prefers-reduced-motion` is set and the selection changes
- **THEN** the indicator does not slide: it appears under the new tab and its colour fades over `motion-duration-fast`

#### Scenario: Hover line, reduced motion and contrast

- **WHEN** the pointer enters a tab, with and without a `prefers-reduced-motion` preference
- **THEN** the line is drawn in place by the colour transition of `motion-duration-hover` only, with no slide, growth or transform; on the page tab bar's `surface-canvas` it is 1.84:1 in the light theme and 2.10:1 in the dark theme (1.96:1 and 1.89:1 on `surface-default` in the inspector), and the fill alone is 1.06:1 and 1.35:1 on `surface-canvas`

#### Scenario: The first page tab hover sticks out

- **WHEN** the pointer is over the first page tab, which is not selected, in a 1440 px window
- **THEN** its `surface-hover` fill and its 2 px `border-strong` line start 28 px from the left edge (12 px before the inset line) and end at the tab's right edge; its label is still 40 px from the left edge and does not move; the row's 1 px line still starts at 40 px and the other tabs do not move

#### Scenario: The first page tab hover at 640 to 1023 px

- **WHEN** the pointer is over the first page tab, which is not selected, in an 800 px window
- **THEN** the fill and the line start 12 px from the left edge (`space-3` before the 24 px inset line) and the label is 24 px from the left edge

#### Scenario: The first page tab hover below 640 px

- **WHEN** the pointer is over the first page tab, which is not selected, in a 400 px window, where the tab list scrolls
- **THEN** the fill and the line start on the inset line (16 px from the left edge), nothing is clipped half-way, and the label does not move

#### Scenario: The selected first page tab hovered

- **WHEN** the pointer is over the first page tab while it is selected, in a 1440 px window
- **THEN** it has the fill starting at 28 px, no `border-strong` hover line anywhere on it, the 2 px `accent-fill` indicator from 40 px to the tab's right edge, and the label, the row's line and the indicator are where they are without hover

#### Scenario: Other tabs and inspector tabs do not stick out

- **WHEN** the pointer is over the second page tab, or over the first inspector tab
- **THEN** the fill and the line follow the tab's own box, with no outset

### Requirement: Inspector panel

`InspectorPanel` SHALL show a header with title, meta line and a close button labelled `Close <title>`, and SHALL call `onClose` on `Esc` from anywhere inside. In mode `sheet` it SHALL be a modal `dialog` that traps focus and moves focus inside; in `push` and `overlay` it SHALL be `complementary`, labelled by the title, not modal, with no scrim and no focus trap. The panel is 400 px wide and full height.

#### Scenario: Escape

- **WHEN** `Esc` is pressed inside the panel
- **THEN** `onClose` is called

#### Scenario: Sheet

- **WHEN** the mode is `sheet`
- **THEN** the panel is a `dialog` with focus inside it

#### Scenario: Overlay

- **WHEN** the mode is `overlay`
- **THEN** the panel is not modal and the canvas stays in the tab order

### Requirement: Copy button

`CopyButton` SHALL be a secondary button by default and SHALL take `variant` `"ghost"`, which draws it as a ghost button with no border (the `copy` icon stays); in both it SHALL call `getText`, write the result to the clipboard and show the `check` icon and "Copied" for 2000 ms in a `role="status"`. When `navigator.clipboard` is missing or the write rejects it SHALL show "Couldn’t copy" in the `role="status"` text, in the `caption` text style and the `status-error` colour, and SHALL NOT show "Copied" or throw. That text SHALL stay until the next click on the button (a new click clears it), as the "Copied" text does not. The text when `getText` itself fails stays the `loadFailed` prop, or "Couldn’t copy" when the prop is not given. `CopyButton` SHALL take an optional `onFailed` callback, called once for each failed copy (a failed clipboard write, or a failed `getText` without `loadFailed`), an optional `onCopied` callback, called once for each successful copy (after "Copied" is set), and an optional `quietFailure` flag; with `quietFailure` it SHALL show no text for a failed copy and leave the message to the caller. All three are off by default; a callback that throws SHALL NOT change what the button shows.

#### Scenario: Copied

- **WHEN** `getText` resolves and the clipboard accepts it
- **THEN** "Copied" shows, and is gone after 2 s

#### Scenario: Ghost

- **WHEN** a `CopyButton` is rendered with `variant` "ghost" and `size` "sm"
- **THEN** it is a ghost `s` button with the `copy` icon and no border, and copies and shows "Copied" as above

#### Scenario: Clipboard denied

- **WHEN** the clipboard write rejects, or `navigator.clipboard` is undefined
- **THEN** "Couldn’t copy" shows in `caption` and `status-error`, the old sentence "Could not copy. Select the text and copy it by hand." shows nowhere, and "Copied" does not

#### Scenario: The error stays until the next click

- **WHEN** a copy has failed and 10 s pass
- **THEN** "Couldn’t copy" is still shown; a click that succeeds replaces it with "Copied", a click that fails again shows it again

#### Scenario: A failure the caller shows

- **WHEN** a `CopyButton` with `quietFailure` and `onFailed` is rendered and the clipboard write rejects
- **THEN** `onFailed` is called once, and the status text next to the button stays empty

#### Scenario: Load failed

- **WHEN** `getText` rejects and `loadFailed` is "Couldn’t load the text"
- **THEN** the status text is "Couldn’t load the text", as before

### Requirement: Selection and modes

"Show query" SHALL open the panel on Query; "Edit with AI" SHALL open it on Edit. The source widget SHALL have the `selected` state and the opener `aria-expanded="true"` with `aria-controls` naming the panel (the opener is a disclosure, so it has no `aria-pressed`). Clicking another widget, or its Show query or Edit button, while open SHALL switch the panel to that widget and keep the tab. Close or `Esc` SHALL return focus to the opener. By viewport: ≥ 1024 `push` (the canvas shrinks by 400), 640–1023 `overlay`, below 640 `sheet`. The header meta SHALL read `<component label> · <period or "All time">`. A viewer SHALL have no Edit tab. The Edit tab SHALL hold the existing `EditForm` unchanged.

#### Scenario: Open and switch

- **WHEN** the user opens "Show query of X" and then clicks widget Y
- **THEN** the Query tab is selected, the opener has `aria-expanded="true"` and `aria-controls` equal to the panel's id, and the heading changes to Y

#### Scenario: Focus returns

- **WHEN** `Esc` is pressed
- **THEN** the panel closes and focus returns to the opener

#### Scenario: Viewer

- **WHEN** the role is `viewer`
- **THEN** there is no Edit tab and no "Edit with AI" button

#### Scenario: Modes

- **WHEN** the viewport is 1280, 800 and 375
- **THEN** the panel is `push`, `overlay` and a `dialog`

### Requirement: Grid by canvas width

Rows SHALL follow the canvas width, not the viewport: from 600 px a row is side by side, in one line when every widget gets its minimum width (KPI 200 px, charts 300, table 320) in proportion or at equal widths, otherwise in more lines (`layout-rules` "Lines at a narrow width"); below 600 px each widget is its own line, in reading order. When the canvas shrinks beside the inspector, rows SHALL be drawn again; the stored layout does not change.

#### Scenario: Breakpoints

- **WHEN** the canvas is 1040, 880 and 500 wide
- **THEN** a row of four KPI cards is one line at 1040 and 880, and at 500 every widget is a line of its own

#### Scenario: Panel open at 1440

- **WHEN** the viewport is 1440 and the panel is open
- **THEN** the canvas is 1052 wide (1440 - 340 - 48; 652 with the inspector open beside it), the rows are drawn side by side and there is no horizontal scroll

### Requirement: Query tab

The Query tab SHALL show, in order: "Copy for AI" (the text is fetched from the copy route on click, not on open); Assumptions with the subheading "What the AI decided on its own. Check these first." and, with none, "The AI left no notes for this widget."; Query details (Source as `name · PostgreSQL|CSV`, Period or "No date limit", the Date column (a row under Period, only when there is a period), Filters or "None", Aggregation, Grouping, Sort and Limit when not null, Result as `<rowCount> rows` plus `· first <n> rows only` when truncated); SQL (the `displaySql` of the run result in a scroll region, collapsed to 5 lines, with "Show full query · <n> lines" and "Show less", and a "Copy SQL" that copies `sql` from the copy route: a ghost `s` button with the `copy` icon, with no border, because it is secondary to "Copy for AI", which keeps its border); Parameters (`$n` and value, or "No parameters."); and "This query is read-only: it runs on a read-only connection." Model and data text SHALL render as text, never HTML.

#### Scenario: Copy SQL is ghost

- **WHEN** the Query tab is open
- **THEN** "Copy SQL" is a ghost `s` button with the `copy` icon and "Copy for AI" is a secondary button

#### Scenario: Copy actions

- **WHEN** the user clicks "Copy for AI", and then "Copy SQL"
- **THEN** a `POST` to the copy route is made and the clipboard gets `forAi`, then `sql`

#### Scenario: The SQL scrolls, never breaks a word

- **WHEN** a display SQL line is longer than the panel
- **THEN** the line wraps at a space (an identifier such as `ariel_product_metrics` is never split), the SQL block has a `border-default` frame and no edge shadow, only a single token longer than the panel scrolls sideways, and the block is a `region` named "Query text" with `tabindex="0"` that takes the keyboard focus and shows a visible focus ring

#### Scenario: Collapsed SQL

- **WHEN** the display SQL has 8 lines
- **THEN** 5 show, with the toggle "Show full query · 8 lines"

#### Scenario: No assumptions

- **WHEN** the widget has no assumptions
- **THEN** the empty-state sentence shows

#### Scenario: No run result

- **WHEN** the widget has no run result, or the run failed
- **THEN** SQL and Parameters show "Run the widget to see its SQL.", while details and Copy for AI still work

#### Scenario: The Query details dates

- **WHEN** the Query tab opens for a widget whose period is a `between` from 2026-02-01 to 2026-03-31 on `created_at`
- **THEN** Query details has Period "1 Feb – 31 Mar 2026" and, under it, Date column "Created at"; for a widget with no period it has Period "No date limit" and no Date column row

### Requirement: Change an assumption or polarity

Each assumption SHALL have a "Change" button, hidden for a viewer, that opens the Edit tab with `Change this: "<sentence>". Instead: ` prefilled. A KPI card SHALL also show a "Direction" row (`Higher is better`, `Lower is better`, `Neutral`) with a "Change" select that saves `props.polarity` and adds `/props/polarity` to `pinned` through `PUT /dashboards/{id}` with `baseVersion`; on `409` it SHALL reload the dashboard and show the fixed conflict sentence.

#### Scenario: Assumption

- **WHEN** an editor clicks "Change" on an assumption
- **THEN** the Edit tab opens with the prefilled instruction

#### Scenario: Polarity pinned

- **WHEN** an editor selects `Lower is better`
- **THEN** the `PUT` body has `props.polarity` and `pinned` including `/props/polarity`

#### Scenario: Conflict

- **WHEN** the `PUT` answers `409`
- **THEN** the dashboard reloads and the conflict sentence shows

#### Scenario: Viewer

- **WHEN** the role is `viewer`
- **THEN** no "Change" button is shown, and "Copy for AI" still works

### Requirement: Widget changes while open

When the open widget is removed (an AI edit, "Undo last change", a delete elsewhere) the panel SHALL close and focus SHALL go to the canvas `h1`. When its dashboard version changes the copy texts SHALL be fetched again, and an older version's SQL SHALL NOT be shown.

#### Scenario: Removed

- **WHEN** the open widget no longer exists after a reload
- **THEN** the panel closes and focus is on the `h1`

#### Scenario: Version change

- **WHEN** an applied edit raises the version by one
- **THEN** the next copy fetches again

### Requirement: The Edit tab has three sections

The Edit tab SHALL show, top to bottom, "Settings", then "History" (the History section is collapsed to its latest 5 rows, see its requirement), then, last and under a line, the button "Remove widget" ("Remove widget in the Edit tab"). The AI field of an earlier version ("Refine this widget") is not in this tab: a change in words is made in the Ask AI panel. The Direction select SHALL NOT be in the Query tab. The direction line the Query tab shows from `props.polarity` SHALL have a "Change" button for editors that opens the Edit tab with the "Which change is good" field of that line (the column's row for a table) focused; viewers SHALL see the line without the button.

#### Scenario: The order

- **WHEN** an editor opens the Edit tab
- **THEN** "Settings" and "History" appear in that order, so the settings do not move down as the history grows, and "Remove widget" is last, under a line

#### Scenario: Change on the direction line

- **WHEN** an editor presses "Change" on the line "Higher is better" of a KPI card
- **THEN** the Edit tab opens with the "Which change is good" control focused

### Requirement: Settings in the Edit tab

"Settings" SHALL have the subtitle "Apply at once. Edited fields are pinned, so AI won't change them." and the fields of the widget's type, hidden (not disabled) where the type lacks them: **Title** (always; a text field; `/props/title`, for a `Filter` `/props/label`; 1 to 80 characters, applied on blur or Enter; an empty value removes the prop where it is optional and is an error where it is required), **Which change is good** (a `SegmentedControl` of "Higher is better", "Lower is better", "Neutral"; a `KpiCard`: `/props/polarity`; a `DataTable`: one row per `delta` column, `/props/columns/<field>/polarity`), and **Sort** (a `BarChart`: `props.categoryOrder`, "Largest first" (`value_desc`) or "Natural order" (`natural`), pinned as `/props/categoryOrder`; a `DataTable`: the first entry of `query.orderBy` from the aliases of the query, with `props.sort` set in step, pinned as `/query/orderBy` and `/props/sort`; the control follows the design system's `Select` until the designer draws it). Every change SHALL be one save of the dashboard with `baseVersion` and SHALL add the field's paths to `pinned`. A conflict SHALL reload the dashboard and say so; a failure SHALL keep the old value.

#### Scenario: Fields by type

- **WHEN** the Edit tab opens for a `KpiCard`, a `BarChart`, a `DataTable` with a delta column, a `DataTable` without one, a `LineChart` and a `Filter`
- **THEN** the fields shown are: Title and Which change is good; Title and Sort; Title, Which change is good and Sort; Title and Sort; Title; Title

#### Scenario: A manual edit pins

- **WHEN** a person selects "Lower is better" on a KPI card
- **THEN** one save writes `polarity` `lower_is_better` and adds `/props/polarity` to `pinned`, and the pin shows pressed

#### Scenario: Sort on a bar chart

- **WHEN** a person chooses "Natural order" on a `BarChart`
- **THEN** one save sets `props.categoryOrder` to `natural` and pins `/props/categoryOrder`, and `query.orderBy` is unchanged

#### Scenario: Sort on a table

- **WHEN** a person chooses "Total, highest first" on a `DataTable` whose column `total` exists
- **THEN** one save sets `query.orderBy[0]` to `{ by: "total", dir: "desc" }` and `props.sort` to `{ field: "total", direction: "desc" }`, and pins `/query/orderBy` and `/props/sort`

#### Scenario: A title that is not valid

- **WHEN** the Title of a `KpiCard` is emptied
- **THEN** the field shows "Enter a title of 1 to 80 characters." and nothing is saved

### Requirement: A pin toggle after each field label

Each Settings field SHALL have, right after its label, an `IconButton` with `aria-pressed`: pressed (filled pin) when all of the field's paths are pinned, not pressed (outline pin) otherwise. Its tooltip SHALL read "Pinned: AI won't change this" or "Not pinned: AI can change this", and its accessible name SHALL be fixed and include the field ("Pin Which change is good", "Pin Which change is good, <column label>", "Pin Title", "Pin Sort"). Pressing it on an unchanged field SHALL pin the present value; pressing it on a pinned field SHALL remove only the pin and leave the value and every other field unchanged. At 8 pins the toggle SHALL NOT pin and SHALL say "You can pin at most 8 fields on one widget."

#### Scenario: Pin an AI value

- **WHEN** the toggle of "Title" is pressed on an unchanged title
- **THEN** `/props/title` is added to `pinned` in one save and the title is unchanged

#### Scenario: Unpin

- **WHEN** the toggle of a pinned field is pressed
- **THEN** the path leaves `pinned`, the value stays, and the history shows `Unpinned "<field label>"` by "You"

### Requirement: History with Undo of this widget's latest entry

The "History" section SHALL list this widget's versions, newest first, the latest 5 rows only with a ghost "Show all (N)" button with the `chevron-down` icon (N is the number of rows; `aria-expanded`, "Show fewer" when open) when there are more, each with its text on the left and "<who> · <when>" on the right ("You · now", "AI · 6 min ago"): `Created from "<request>"` (AI, the generation), `Set "<value>"` (You, a manual field change; the new title for the title), `Pinned "<field label>"` and `Unpinned "<field label>"` (You), `Changed from "<request>"` (AI, a Refine), `Undo: <what it took back>` (You, an undo of a field, for example `Undo: unpinned "Title"`, by the entry before it) or `Undid the AI edit` (You). A run of pin and unpin entries of one field SHALL be one row: an odd run shows its latest toggle, and an even run (the field is back where it was) shows nothing. Its header row SHALL hold a ghost `IconButton` with the `undo-2` icon named `Undo: <text of the latest entry, its first letter in lower case>` (`Undo: unpinned "Title"`). Undo SHALL be enabled when the latest entry is a manual change, a pin toggle or an AI edit and an earlier version holds the widget; it SHALL save the current dashboard (by the ordinary save with `baseVersion`, a conflict handled as for any save) with only this widget replaced by its copy from the version before that entry, value and `pinned` list included, recording an `undo` entry. It SHALL work when another widget changed later and SHALL NOT change any other widget. An undo SHALL NOT be undoable, there SHALL be no redo and no Undo of an older entry, and the button SHALL then be disabled with "Nothing to undo.".

#### Scenario: Undo the last manual change

- **WHEN** a person unpins "Which change is good" and presses Undo
- **THEN** the pin is pressed again, the history shows `Undo: unpinned "Which change is good"` by "You", and the other widgets are untouched

#### Scenario: Another widget changed later

- **WHEN** another widget was saved after this widget's latest entry and Undo is pressed
- **THEN** only this widget goes back; the other widget keeps its newer state

#### Scenario: An undo is not undone

- **WHEN** the latest entry is an undo
- **THEN** Undo is disabled with "Nothing to undo."

#### Scenario: AI entries

- **WHEN** the widget was created by generation and later edited with Refine
- **THEN** the history shows `Changed from "<request>"` (AI) above `Created from "<request>"` (AI), and Undo reverts the Refine, not the creation

#### Scenario: A long history

- **GIVEN** a widget with 8 history rows
- **THEN** 5 show with "Show all (8)", pressing it shows all 8 with "Show fewer", and Undo is unchanged

#### Scenario: Show all has a chevron

- **WHEN** the History section has more than 5 rows
- **THEN** its "Show all (N)" button (and "Show fewer" once open) is a ghost `s` Button with `ChevronDownIcon`

### Requirement: The Query tab lists Choices

The Query tab SHALL show a "Choices" section with the subtitle "What AI decided and what you set. Check these first.", listing the widget's value-rule rows, stored assumptions, direction lines, and one row "<field label>: <value>" per pinned Settings field (Title, Sort) that is not a direction. A pinned direction SHALL be the direction line only. Rows SHALL be one list on `surface-sunken`, `radius-control`, 1 px `border-default`, dividers between. With no row: "Nothing to check here.".

#### Scenario: A mixed widget

- **WHEN** a KPI card has one assumption, an unpinned direction and a pinned title "Won leads"
- **THEN** the rows are the assumption (AI), "Direction unclear: a rise is not marked as good or bad" (AI) and "Title: Won leads" (You), each with its badge and, for an editor, "Change"

#### Scenario: A pinned direction

- **WHEN** `/props/polarity` is pinned and the direction is "Lower is better"
- **THEN** the direction line "Lower is better" has the source "You" and there is no separate "Which change is good" row

#### Scenario: A table with two delta columns

- **WHEN** only the first delta column's polarity is pinned
- **THEN** its line is "You" and the second column's line is "AI"

#### Scenario: Another person's choice, for a viewer

- **WHEN** a viewer opens the Query tab and the title was pinned by a person named Ana
- **THEN** the row's badge reads "Set by Ana" and there is no "Change"

#### Scenario: No known actor

- **WHEN** the pin comes from a version with no recorded actor
- **THEN** the badge reads "Set by a person"

#### Scenario: Change opens the right field

- **WHEN** an editor presses "Change" on "Title: Won leads"
- **THEN** the Edit tab opens with the Title field focused, and on an assumption it opens with the AI field prefilled

#### Scenario: The look of the list

- **WHEN** the Choices section shows two rows
- **THEN** they are in one box with `surface-sunken` background and `radius-control` corners, with a 1 px `border-default` divider between them, as the History list is

#### Scenario: A merged column

- **GIVEN** a bar chart by `city`, a rule that merges four spellings as `Kyiv`, and the assumption "City names are used as stored" (AI)
- **WHEN** an editor opens the Query tab
- **THEN** the first row is "“city”: 4 spellings merged as “Kyiv”." with the source "You", `Change` and `Undo`, and "City names are used as stored" follows it, unchanged

#### Scenario: Several groups

- **GIVEN** three rules on `status` that hold 8 spellings in all, none renamed
- **THEN** an editor sees "“status”: 3 groups merged, 8 spellings in all." with `Change` and `Undo` on a second row, and no `Show`

#### Scenario: A column the widget does not read

- **GIVEN** a rule on `city` and a KPI card that reads only `amount`
- **THEN** its Choices has no rule row

#### Scenario: A viewer

- **WHEN** a viewer opens the Query tab of the merged bar chart
- **THEN** the row has `Show` and no `Change` or `Undo`

#### Scenario: A spelling assumption is hidden while a rule is active

- **GIVEN** a bar chart by `city` whose assumptions are "Counts orders per city" and "City names are used as stored", with `spellings` `[{"assumption":1,"column":"city"}]`, and a rule on `city`
- **WHEN** an editor opens the Query tab
- **THEN** the rule row is first, "Counts orders per city" follows, and "City names are used as stored" is not listed

#### Scenario: The rule is removed

- **WHEN** the rule is removed (Undo or Remove)
- **THEN** "City names are used as stored" is listed again

#### Scenario: A spelling assumption of another column

- **GIVEN** the same widget with a rule on `status` only
- **THEN** "City names are used as stored" is listed

### Requirement: A Period row in Choices, and "Change period" leads to it

The Query tab SHALL show, for a widget whose query has a period, a row "Period: <the period>, by <the column>" with the period written by `date-formats` ("Period: 1 Feb – 31 Mar 2026, by Created at") with the source AI, after the direction lines, whose "Change" (editors) opens the Edit tab with the AI field prefilled `Change this: "Period: <text>". Instead: `. The row SHALL NOT be in Copy for AI. The empty state's "Change period" SHALL open the inspector on the Query tab, scroll the Choices list to this row and focus its "Change" button (a viewer, who has none, gets the row's text focused).

#### Scenario: From the empty state

- **WHEN** an editor presses "Change period" on an empty widget
- **THEN** the Query tab opens with the Period row in view and its "Change" button focused

#### Scenario: Not copied

- **WHEN** the widget is copied for AI
- **THEN** the "Choices:" section has no Period line (the period is in "What it shows")

#### Scenario: The Period row's words

- **WHEN** the Query tab shows the Choices of a widget whose period is 2026-02-01 to 2026-03-31 on `created_at`
- **THEN** the row reads "Period: 1 Feb – 31 Mar 2026, by Created at", and "Change" opens the Edit tab with the field prefilled `Change this: "Period: 1 Feb – 31 Mar 2026, by Created at". Instead: `

### Requirement: Sort by, with a direction toggle

The Sort field of the Settings section SHALL be a select labelled "Sort by" followed by an icon toggle for the direction (`arrow-down-wide-narrow` when descending, `arrow-up-narrow-wide` when ascending), named `Sort direction: <text>` with that text as its tooltip ("Highest first" or "Lowest first" for a measure, "Descending" or "Ascending" for a category), hidden when "Natural order" is chosen. A `BarChart` SHALL offer its measure, its category (alphabetical) and "Natural order"; a `DataTable` SHALL offer every measure and dimension and no "Natural order". Sort by SHALL write `query.orderBy` and, for a `BarChart`, `categoryOrder` as follows: a measure descending sets `orderBy` to that one entry and `categoryOrder` to `value_desc`; a measure ascending or a category in either direction sets that one entry and `natural`; "Natural order" sets `orderBy` to none and `natural`. For a `DataTable` it SHALL replace the first `orderBy` entry (keeping later entries that name another alias) and keep `props.sort` in step. The control SHALL read a stored `BarChart` with `categoryOrder` `value_desc` as its measure descending, `natural` as `orderBy[0]` or "Natural order" when there is none, and a `DataTable` as `orderBy[0]`. The pins of the field SHALL be `/query/orderBy` with `/props/categoryOrder` for a bar chart and `/query/orderBy` with `/props/sort` for a table, and the toggle shall be pressed only when all are pinned. The prop `categoryOrder` SHALL keep its two values.

#### Scenario: A bar chart sorted by its measure ascending

- **WHEN** a person chooses the measure and presses the direction toggle on a bar chart
- **THEN** one save sets `orderBy` to the measure ascending and `categoryOrder` to `natural`, pins `/query/orderBy` and `/props/categoryOrder`, and the toggle shows `arrow-up-narrow-wide` with the tooltip "Lowest first"

#### Scenario: Natural order

- **WHEN** a person chooses "Natural order"
- **THEN** `orderBy` is empty, `categoryOrder` is `natural` and the direction toggle is hidden

#### Scenario: A stored dashboard

- **WHEN** a bar chart has `categoryOrder` `value_desc` and no `orderBy`
- **THEN** the control shows the measure with the descending toggle

#### Scenario: A table

- **WHEN** a person chooses a column on a table with `orderBy` `[a desc, b asc]`
- **THEN** the first entry becomes that column and the later entry for another alias stays, and `props.sort` follows

### Requirement: The history text of an AI refine

An entry made by an AI edit SHALL read `Refined: "<request>"`, where `<request>` is what the person typed: when the request was made with "Change" on a Choices row (the Edit tab’s AI field was prefilled with `Change this: "<sentence>". Instead: `), the prefilled part is left out and only the text the person added is shown (`Refined: "show without cancelled and returned"`), in the widget’s History list and in Version history alike (the designer’s #921). The stored request and what the AI receives are unchanged, and a request that does not start with that prefix is shown whole; the generation entry SHALL keep `Created from "<request>"`. A Sort by change SHALL read `Set "<name>, <direction text>"` or `Set "Natural order"`, and the Choices row `Sort: <name>, <direction text>` or `Sort: Natural order`.

#### Scenario: The pair

- **WHEN** a widget was generated and then refined
- **THEN** the history shows `Refined: "<request>"` above `Created from "<request>"`

#### Scenario: A request made with Change

- **WHEN** an editor presses "Change" on a choice, types "show without cancelled and returned" after the prefilled `Change this: "<sentence>". Instead: ` and sends it
- **THEN** the widget’s History and Version history show `Refined: "show without cancelled and returned"`, with no `Change this:` and no sentence in it

### Requirement: The focus ring shows after "Change"

A Settings control focused by "Change" (the direction line, a Title row or a Sort row) SHALL show the focus ring (the `focus-ring-surface` shape), also though the focus is programmatic and a mouse click came before; the ring SHALL go away on blur, a keyboard user's own focus ring SHALL be unchanged and a mouse click on a segment SHALL still show none.

#### Scenario: Change on the direction line

- **WHEN** an editor presses "Change" on the direction line with the mouse
- **THEN** the selected segment of "Which change is good" has focus and shows the ring, and loses it on blur

### Requirement: An unknown author reads "Set manually"

The badge of a person's choice SHALL read "You" for the caller's own pin, "Set by <name>" for another known person and "Set manually" when no author is known or the request for them failed; "Set by a person" SHALL NOT be used.

#### Scenario: No known author

- **WHEN** the choices route answers `by: null` for a pinned title
- **THEN** the badge reads "Set manually"

### Requirement: The Result row says "1 row" and gives a currency KPI's exact value

The "Result" row of Query details SHALL read "1 row" for one row (it read "1 rows") and "<n> rows" otherwise, with the truncation text unchanged. For a widget that is a currency KPI whose value is shown with its fraction digits cut, it SHALL read `1 row · <exact value>`, the exact value being the currency format with the currency's own fraction digits ("1 row · €1,344,500.00").

#### Scenario: A KPI

- **WHEN** a KPI card shows "€1,344,500" for the value 1344500
- **THEN** the Result row reads "1 row · €1,344,500.00"

#### Scenario: Other widgets

- **WHEN** a bar chart returns 7 rows, or a KPI shows "€12.50"
- **THEN** the Result row reads "7 rows", or "1 row"

### Requirement: A title change is saved once

The title field of the Edit tab's Settings SHALL save a changed title once. While a save of the title is in flight, a further commit of the field (the Enter key or the loss of focus, which the busy field causes by becoming disabled) SHALL do nothing; it SHALL be released when the save settles, and a failed save SHALL still restore the field to the widget's title. A commit of an unchanged title SHALL save nothing, and an invalid title SHALL show its error and save nothing, as before.

#### Scenario: Enter and then blur

- **WHEN** the person changes the title, presses Enter, and the field loses focus before the save has finished
- **THEN** exactly one save is sent, and the dashboard has one new version and one History entry for it

#### Scenario: A failed save

- **WHEN** the save of the title fails
- **THEN** the field shows the widget's title again, and a later change can be saved

### Requirement: The Query tab has an Export data section

The Query tab of every widget that is not a Filter SHALL end, after Parameters and before the read-only note, with a section headed "Export data" (a viewer sees it too: the Query tab is the viewer's). It SHALL say "Download the rows of this widget, with the dashboard filters you chose. At most <limit> rows." (`<limit>` the widget's `query.limit`) and have two buttons, "Download CSV" and "Download Excel" (design-system `Button`, secondary, size s, the `download` icon; no icon-only button). No icon SHALL be added to the widget header. The buttons SHALL call `POST /dashboards/{id}/widgets/{widgetId}/export?format=csv|xlsx` with `{ filters }`, the dashboard filters that have a value (those Copy for AI and Copy SQL already carry; none when none is chosen), through the app's own request code, so that the CSRF header of a cookie session or the bearer token of token mode is sent. The answer SHALL be read as a Blob, the file name taken from `Content-Disposition` (`filename*`, else `filename`), and saved by a detached `<a download>` whose object URL is revoked after 10 seconds. A form post SHALL NOT be used.

While a download runs both buttons SHALL be disabled and `aria-busy`, the pressed button SHALL read "Preparing…", a `role="status"` line SHALL say "Preparing your file. This can take a few seconds." and a "Cancel" button SHALL abort the request. When it ends the status SHALL read "Downloaded <file name>. <n> rows." (`<n>` from `X-Paneloom-Rows`, grouped as the app groups numbers); when `X-Paneloom-Truncated` is `true` a `warning` Notice SHALL say "The file has the first <n> rows. The result is longer than the limit of this service." A failure SHALL show an `error` Notice (an alert) with one sentence by status and never the raw error: `429` "Too many downloads in a short time. Wait a moment and try again."; `422` `query_rejected` "This query can't be run on the source as it is. Try editing the widget."; `504` "The query took too long. Nothing was downloaded."; `502` "The data source could not be reached."; `404` "This widget no longer exists."; a network failure or a body that stops "The file could not be downloaded. Check your connection and try again."; anything else "The file could not be created. Try again." Focus SHALL stay on the pressed button, and a second download SHALL NOT start while one runs.

#### Scenario: A viewer downloads a CSV

- **GIVEN** a viewer, a chart widget with the filter "Plan is Pro" chosen, and a cookie session
- **WHEN** the viewer presses "Download CSV"
- **THEN** one `POST` is made to the export route with `format=csv`, the `x-paneloom-csrf` header and the body `{ filters: [{ filterId, value }] }`, an `<a download>` with the name from the header is clicked, and the status reads "Downloaded <name>. <n> rows."

#### Scenario: Token mode

- **WHEN** the app is in token mode and the button is pressed
- **THEN** the call carries `Authorization: Bearer <token>` and no CSRF header

#### Scenario: Busy and cancel

- **GIVEN** a download that has not finished
- **WHEN** the section is looked at, and then "Cancel" is pressed
- **THEN** both buttons are disabled with `aria-busy`, the pressed one reads "Preparing…", the status line is shown, and Cancel aborts the request, clears the status and enables the buttons with no Notice

#### Scenario: A cut file

- **WHEN** the answer has `X-Paneloom-Truncated: true` and `X-Paneloom-Rows: 10000`
- **THEN** the warning "The file has the first 10,000 rows. The result is longer than the limit of this service." is shown

#### Scenario: Failures in plain words

- **WHEN** the export answers `429`, `422` `query_rejected`, `504`, `502`, `404`, a network error, and `500`
- **THEN** the Notice shows the sentence of that status, and none shows an error code, a status number or raw text

#### Scenario: A Filter widget

- **WHEN** the inspector is open on a Filter widget
- **THEN** there is no Export data section

#### Scenario: The header is unchanged

- **WHEN** a widget header is rendered
- **THEN** its icons are, in order, Show as table (where present), the divider, Show query and Edit, and no export control

#### Scenario: Keyboard and narrow screens

- **WHEN** the section is reached by keyboard, and the inspector is the full-screen sheet at 360 px
- **THEN** both buttons are reachable in tab order after the Parameters, focus is visible, nothing is cut, and the page does not scroll sideways

### Requirement: A refused export shows the cost-guard sentence

When the export answers `422` `query_too_expensive`, the Export data section SHALL show the same sentence as the widget's run error for that answer (built from the answer's `reason`, `estimated` and `limit`), not the generic "The file could not be created. Try again." The other failure sentences of the section are unchanged.

#### Scenario: Too expensive

- **WHEN** the export answers `422` `{ error: "query_too_expensive", reason: "rows", estimated: 9000000, limit: 5000000 }`
- **THEN** the Notice shows the sentence the widget shows for that answer, and not "The file could not be created. Try again."

### Requirement: Inspector section titles use the heading style

The section titles of the inspector (Choices, Query details, SQL, Parameters, and Settings and History of the Edit tab) SHALL use the text style `heading` (Geist Medium 16/24), as in the designer's handoff of 18 Nov.

#### Scenario: A section title

- **WHEN** the Query tab is open
- **THEN** "Choices", "Query details", "SQL" and "Parameters" are in the `heading` style

### Requirement: The Query tab names the joins

This requirement extends "Query tab". For a widget with joins, "Query details" SHALL have a row "Joins" (after Filters, before Dashboard filter) whose value is the joined line of `queryDetails` ("customers, products"), and no row when there is no join. The "Source" row reads `name · PostgreSQL|CSV` as before (a MySQL label comes with its adapter). Nothing else of the tab changes for a widget with no join.

#### Scenario: A joined widget

- **WHEN** the Query tab of a widget joined to `customers` is open
- **THEN** the details have the row "Joins: customers"

#### Scenario: No join

- **WHEN** the tab of any other widget is open
- **THEN** there is no "Joins" row

### Requirement: The Query tab suggests SQL for the database, and never runs it

The Query tab of a widget that is not a Filter SHALL show, after Parameters and before "Export data", a section headed "Make this query cheaper" (an `h3` with an id, the section `aria-labelledby` it), only when the widget's latest run answer or its latest `query_too_expensive` refusal carried `hints` (`join-hints`); otherwise the section is absent. Every role that can see the tab sees it: the identifiers in it are in the SQL above it. The section SHALL start with the paragraph "Paneloom only reads your data. Someone who can change the database can run this SQL to make the query faster." and then show, for each entry of `hints.indexes`, and for `hints.view`, one block:

- A line of text, one of: for an index, "Index on <table> (<columns>)" and below it "This query reads about <rows> rows of <table> to join it. An index on these columns may let the database skip most of them." (`<rows>` as the app writes counts: "4 million"); for the view, "A view that joins <tables>" and below it "A view is not faster by itself. It gives you one table to point a widget at, and a place to decide how repeated rows are handled. Ask whoever runs the database about a materialized view if it is still slow." (a view block is shown only after a refusal).
- The `sql` of the hint, in a read-only `<pre><code>` that is a focusable region (`tabindex="0"`, `role="region"`, `aria-label` "Suggested SQL: <the line of text>"), set as text (never as markup), wrapping within the panel or scrolling inside itself so that the page does not scroll sideways at 320 px.
- A design-system `CopyButton`, secondary, size sm, labelled "Copy index SQL" or "Copy view SQL", that copies exactly the text shown (no fetch, no change), with its status in the button's own `role="status"` line.

The section SHALL use no Notice, no modal, no toast and no colour as the only carrier of meaning, SHALL read in both themes with the tokens, and SHALL NOT contain a button that runs, applies or sends the SQL anywhere, a link that does, or any `fetch` of it. The hint is ephemeral: it is held with the run answer and is gone when the widget is run again without it. The wording and the place of the section are confirmed by the designer (this change carries her intro text).

#### Scenario: An index hint

- **GIVEN** a run answer with `hints.indexes` `[{ table: "orders", columns: ["customer_id"], rows: 4000000, sql }]`
- **WHEN** the Query tab opens
- **THEN** the section shows the intro paragraph, "Index on orders (customer_id)", the sentence with "4 million", the SQL in a region named "Suggested SQL: Index on orders (customer_id)", and a "Copy index SQL" button; there is no "Copy view SQL"

#### Scenario: A refusal with a view

- **GIVEN** a `query_too_expensive` refusal with `hints.view`
- **WHEN** the Query tab opens on that widget
- **THEN** the view block shows with "Copy view SQL", and the widget's own error sentence is unchanged

#### Scenario: Copy

- **WHEN** "Copy index SQL" is pressed
- **THEN** the clipboard holds exactly the `sql` of the hint, the button's status says "Copied", and no request is made

#### Scenario: Nothing to say

- **WHEN** the widget has no joins, or its answer has no `hints`
- **THEN** the section is absent and the tab is as before

#### Scenario: Text, not markup

- **GIVEN** a hint whose `sql` contains `<img src=x onerror=alert(1)>` and `</pre>`
- **WHEN** the tab renders it
- **THEN** it is shown as characters and no element is created from it

#### Scenario: Keyboard and screen reader

- **WHEN** the section is reached with the keyboard
- **THEN** the region takes focus in the tab order and scrolls with the arrow keys, the button is reachable and has a visible focus ring, the status is announced, and the heading is in the order of the tab's headings

#### Scenario: Narrow and dark

- **WHEN** the panel is 320 px wide, in light and in dark
- **THEN** there is no horizontal page scroll, the text and the buttons keep their contrast (the `a11y` job and the layout check pass), and a long line of SQL scrolls inside its region

#### Scenario: It cannot run anything

- **WHEN** the frontend source of the section is searched
- **THEN** it has no call to the API except the existing run, copy and export calls, and the only code that reads the SQL is the display and the clipboard

### Requirement: The ghost buttons of the Query tab have icons

In the Query tab, the "Change" button of a choice row SHALL have the `pencil` icon (`PencilIcon`), and the "Cancel" button of a running export SHALL have the `x` icon (`CloseIcon`); both stay ghost `s` Buttons with the same labels, accessible names and actions.

#### Scenario: Change and Cancel

- **WHEN** an editor sees a choice row, and an export is running
- **THEN** "Change" is a ghost `s` Button with a pencil icon (its accessible name is still "Change: <row text>"), and "Cancel" is a ghost `s` Button with an x icon

### Requirement: A tab can carry a count

A `TabItem` of `Tabs` SHALL take an optional `count` and `countLabel`. With `count` above 0 the tab SHALL draw a `CountBadge` `space-2` after its label, and the tab's accessible name SHALL be the label, a comma and `countLabel` when it is given. The tab's height, padding, indicator, roles, keys and activation SHALL not change; without a count the tab SHALL render as before.

#### Scenario: Reports with one

- **WHEN** `Tabs` has `{ id: "alerts", label: "Alerts" }` and `{ id: "reports", label: "Reports", count: 1, countLabel: "1 needs attention" }`
- **THEN** the Reports tab shows "Reports" and a badge "1", its name is "Reports, 1 needs attention", and the Alerts tab is as before

### Requirement: The Alerts tab of the inspector

This requirement extends "Tabs" and "Selection and modes". For `editor` and `admin`, the inspector of a `KpiCard` or a `LineChart` SHALL have a third tab, "Alerts" (`showAlertsTab`), after Query and Edit, holding the AlertsPanel that `alerts-screens` describes. It SHALL NOT be shown for a bar chart, a table or a filter, and SHALL NOT be shown to a `viewer`. The tab SHALL open from the widget's AlertBell, from the AlertRow link on the Alerts page (`#/dashboards/<id>/alerts/<widgetId>/<alertId>`, which also opens that alert's form), and by selecting it in the tab row. Clicking another widget while the tab is open SHALL keep the tab if that widget has one, and show its Query tab otherwise. Close or Esc SHALL close the inspector and return focus to the control that opened it (the bell when the bell opened it). A form with unsaved changes SHALL be discarded on close; there is no draft.

#### Scenario: A KPI card

- **WHEN** an editor selects a KPI card
- **THEN** the inspector's tabs are Query, Edit and Alerts, and ArrowRight from Edit selects Alerts

#### Scenario: A bar chart

- **WHEN** an editor selects a bar chart while the Alerts tab of a KPI card is open
- **THEN** the inspector shows the bar chart's Query tab and has no Alerts tab

#### Scenario: Closing returns focus

- **WHEN** the tab was opened from the bell and Esc is pressed
- **THEN** the inspector closes, the bell is not pressed and has focus

### Requirement: Remove widget in the Edit tab

The last thing of the Edit tab, under a line (a 1 px `border-default` rule), SHALL be a ghost `Button`, size `m`, with the icon `trash-2` and the label "Remove widget", for every type of widget, wherever the Edit tab is shown (so not for a person who cannot edit). It SHALL open a `confirm` `Dialog` (`dialog-notice`, focus on Cancel, Escape and the scrim cancel) titled `Remove “<title>”?` (the widget's name by the rule of `chat-panel` "A row title names the widget", curly quotes), with the text "You can bring it back from Version history." and the buttons "Cancel" and "Remove widget" (primary). When the widget has alerts, the text SHALL start with "1 alert on this widget will stop working." or "<n> alerts on this widget will stop working." (n above 1) and then continue with the sentence above. The alerts counted are those of the dashboard whose `widgetId` is the widget's (the read that the Alerts tab makes); a widget of a type that cannot have alerts has none. When the alerts cannot be read as the dialog opens, the dialog SHALL show no sentence about alerts and no message that they could not be checked.

Pressing "Remove widget" SHALL save the dashboard through the removal of the chat: the same function (`withoutWidgets`: the widget leaves, a `Filter` that targeted only it leaves with it and one that targeted more keeps the others, every empty row closes) and the same `PUT /api/v1/dashboards/:id` with `baseVersion`, with no `change` and no `appliesMessageId`. The save is a new version; no API change is needed. After the save the dialog SHALL close, the inspector SHALL close, the selection and the scope chip SHALL be cleared and the empty rows SHALL have closed, as after a removal in the chat. Version history lists the new version, and restoring the version before brings the widget back. No toast and no Undo button SHALL be shown after the removal: Version history is the way back. The widget is not removed by the Delete key, nor by an action in its header. On a conflict (`409`) the dashboard SHALL reload and say so, and on any other failure the widget SHALL stay, the dialog SHALL stay open and show the error in a `Notice` with `role="alert"`; nothing is removed unless the save answered `200`.

#### Scenario: The button

- **WHEN** an editor opens the Edit tab of each of a `KpiCard`, a `LineChart`, a `BarChart`, a `DataTable` and a `Filter`
- **THEN** each shows, last and under a line, a ghost `m` button "Remove widget" with the `trash-2` icon

#### Scenario: The dialog

- **WHEN** an editor presses "Remove widget" on the widget "MRR by country"
- **THEN** a confirm dialog "Remove “MRR by country”?" with "You can bring it back from Version history.", "Cancel" and a primary "Remove widget" shows, and focus is on Cancel

#### Scenario: A widget with alerts

- **GIVEN** a KPI card with 1 alert, and another with 2
- **WHEN** "Remove widget" is pressed on each
- **THEN** the texts start with "1 alert on this widget will stop working." and "2 alerts on this widget will stop working.", each followed by "You can bring it back from Version history."

#### Scenario: Cancel

- **WHEN** the dialog is cancelled with Cancel, Escape or the scrim
- **THEN** nothing is saved and the inspector stays open on the widget

#### Scenario: Confirm

- **GIVEN** a dashboard at version 5 with a chart that alone occupies rows 2 and 3, and a table that starts at row 4
- **WHEN** the person removes the chart through the dialog
- **THEN** one `PUT` with `baseVersion` 5 stores version 6 without the chart and with the table moved up to row 2, the dialog and the inspector close, no widget is selected and no scope chip shows

#### Scenario: Undo through Version history

- **WHEN** the person restores version 5 from Version history after the removal
- **THEN** the chart is back in its place

#### Scenario: A Filter goes with its only target

- **GIVEN** a `Filter` that targets only the removed widget
- **WHEN** the widget is removed
- **THEN** the Filter is removed too, as in the chat

#### Scenario: A failed save

- **GIVEN** the save answers `500`
- **WHEN** the person presses "Remove widget" in the dialog
- **THEN** the widget stays, the dialog stays open with an error `Notice`, and no version is added

#### Scenario: A viewer

- **WHEN** a person who cannot edit selects a widget
- **THEN** there is no Edit tab and no "Remove widget"

### Requirement: Who made a Choices row

Each Choices row SHALL have a `ChoiceSource` badge. The source SHALL come from the pinned list: a path in `pinned` is the person's, including a pin on an unchanged AI value, otherwise the AI's; assumptions are always the AI's; a direction line follows the pin of `/props/polarity` or `/props/columns/<field>/polarity`. A person's badge SHALL read "You" for the caller, otherwise "Set by <label>", and "Set by a person" with no known actor.

#### Scenario: A pin of another person

- **WHEN** a row was pinned by Ana and another person opens the tab
- **THEN** its badge reads "Set by Ana"

### Requirement: Change on a Choices row

On a row that is not a value-rule row, "Change" SHALL be shown to editors only: on an assumption it opens the Edit tab with the AI field prefilled, on any other it opens the Edit tab with the matching Settings field focused.

#### Scenario: A viewer has no Change

- **WHEN** a viewer opens the tab of a widget with one assumption
- **THEN** the row has no button

### Requirement: A value-rule row of Choices

There SHALL be one value-rule row per column that the widget reads as a dimension or filter field and that has an active rule, sourced from the newest rule's actor ("You" or "Set by <label>"). Text: one rule, "“<column>”: <n> spellings merged as “<name>”."; more, "“<column>”: <g> groups merged, <n> spellings in all."; more with r renamed rules (`renamed` of the rules list), "“<column>”: <g> groups merged, <r> renamed".

#### Scenario: A renamed group

- **GIVEN** six rules on `channel`, one of them renamed
- **THEN** the row reads "“channel”: 6 groups merged, 1 renamed"

#### Scenario: One renamed rule

- **GIVEN** one rule on `channel` renamed to `in app`
- **THEN** the row reads "“channel”: 2 spellings merged as “in app”."

### Requirement: The actions of a value-rule row

A value-rule row's buttons SHALL be on a second row under its text and badge. An editor sees `Change` and `Undo`; a viewer sees only `Show`. `Show` opens the source's Value rules list scrolled to the column. `Change` does the same and, with exactly one rule, opens its name field focused; with more, no field is open. `Undo` opens the confirm dialog of "Removing rules asks first".

#### Scenario: Change with one group

- **WHEN** an editor presses `Change` on a row of one rule
- **THEN** the Value rules list opens with that rule's name field open and focused

#### Scenario: Change with five groups

- **WHEN** an editor presses `Change` on a row of five rules
- **THEN** the list opens at the column with no field open

#### Scenario: A narrow panel

- **WHEN** the panel is at its narrowest
- **THEN** the text wraps by words over the full row width and no button is cut

### Requirement: A spelling assumption is hidden while a rule is active

A stored assumption SHALL be left out of the list (not struck out) when the widget has a `spellings` entry (`widget-assumptions`) for its index whose column, in one of the widget's tables, has an active rule. An assumption with no entry SHALL NOT be hidden. Hiding is for the list only: the assumption stays stored, returns when the rule is removed, and stays in Copy for AI.

#### Scenario: Hidden and back

- **GIVEN** an assumption with a `spellings` entry for `city` and a rule on `city`
- **WHEN** the rule is removed
- **THEN** the assumption, hidden until then, is listed again

### Requirement: The Query tab's read-only note

The note that ends the Query tab SHALL read "Read-only. Paneloom runs SELECT queries only, and query results are never sent to the model.".

#### Scenario: The note

- **WHEN** the Query tab is open
- **THEN** it ends with that note
