## Context

Read first: `docs/spec.md`, `canvas` "Grid placement", `layout-rules` ("Rows of a layout", "Lines at a narrow width"), `widget-shell` ("Shell frame", "States"), `kpi-card`, `data-notes`, `data-note`, `line-chart`, `bar-chart` ("Bars that fit"), `data-table`, `tooltip`.

What the code does today:

- `packages/frontend/src/canvas/canvas.css`: `.widget > .pl-shell { flex: 1; height: auto; }`. The widget (section) has the row's height, but the shell inside takes its content's height, so a KPI whose body is taller than its slot pushes past the section and over the next line.
- `packages/design-system/src/styles/widget-shell.css`: `.pl-shell { overflow: clip }` and `.pl-shell__body { overflow: clip }`. What does not fit is cut at the bottom, notes first, because they are the last children.
- `low_confidence` draws a footer `Hint` (32 px + padding) under the body, so a KPI in that state loses about 52 px of body on top of its note.
- The canvas gives a KPI one note (`notes[0]`). Charts and the table draw all notes in `.data-notes` under the body.

Sizes used below (`layout-rules`): row unit 72 px, gutter 16 px, widget padding 20 px, header 56 px, body top padding 8 px. Body height of a widget `h` rows high: 160 → 76, 248 → 164, 336 → 252, with no footer; the low-confidence footer takes 44 px more (32 px and 12 px of padding the footer owns), so 248 → 120.

## Decisions

### 1. The rule (designer, #1189)

Decision: nothing is clipped and nothing leaves its row. Row height does not change with data (as decided on 7 Dec, so the dashboard does not jump on every filter).
- Chart: the plot area shrinks to make room for notes.
- Table: the body scrolls; notes stay visible.
- KPI: the notes and the low-confidence badge collapse into one line; the full text is in a tooltip.
Dragging the widget taller gives more room, but the rule must hold without it.

Why: A row that grows with its content makes the dashboard jump whenever data or a filter changes. Clipping hides the notes that explain the number, which breaks the "every number can be traced" principle. A KPI cannot shrink its content, so its notes are the only thing that can give way.

Rejected:
- Row grows to the tallest widget: the layout jumps on every filter.
- Clip silently: a hidden note is worse than a compact one.

Issue: https://github.com/sotream/paneloom/issues/1189

### 2. Engineering: the shell takes the line's height

Decision: `.widget > .pl-shell` is `flex: 1; min-height: 0; height: 100%` (the widget's box is already the exact height of "Grid placement"). The shell's own clip stays for its rounded corners only; no content depends on it, because every part is sized to fit before it reaches the clip.

Why: the clip was hiding the bug. With the box fixed and every part given a height it must fit, the clip has nothing to cut; if it ever does, the browser check of the tasks fails (a body whose `scrollHeight` is above its `clientHeight` outside a scroll area).

Rejected: `overflow: visible` on the shell (a tall body would then draw over the next row, which is the bug in #1189).

### 3. Engineering: one collapse rule when the room is below a minimum

Decision: each widget type has a minimum for what it draws (a line chart 96 px of chart, a table 64 px of scroll area: the sticky header and one row, a bar chart 2 rows of 28 px). The notes block takes `8 + 28 + 20 × (n − 1)` px for `n` notes (the geometry of #1106, not redefined here). When what is left under the notes block is below the minimum, the `n` notes collapse into one `DataNote` of 28 px (the block is then 36 px), with the notes joined by " · " and cut with an ellipsis; its tooltip lists each note on its own line. When even that leaves less than the minimum, the chart or table takes what is left (84 px at the smallest case: 3 rows, `low_confidence`, 120 px of body).

Why: it is the same rule the KPI has (a line plus a tooltip), so a person learns one thing. A single fixed collapse point is easier to test than a measured one.

Rejected: dropping notes (hides what explains the number); shrinking the note text (below the `caption` size nothing reads); letting the widget scroll as a whole (a second scrollbar inside a grid of fixed boxes).

### 4. Engineering: the KPI line sits in the change row

Decision: the one line takes the slot the note has today, at the right of the `Delta` (or of the `ThresholdMeter`'s status row), so a 2-row KPI (76 px of body) keeps its value, its change row and no more. The `low_confidence` footer `Hint` is not drawn on a KPI: its place is the first part of the line, and its text is the first line of the tooltip.

Why: a line under the change row would need another 20 px + `space-2`, and a 2-row card has none to give.

Rejected: a second row for the line (does not fit at 2 rows); the footer hint kept (44 px the card does not have).

## Open questions for the designer

1. **Minimum plot height.** Chosen: 96 px of chart for a line chart, 64 px of scroll area for a table, 2 rows for a bar chart, and the collapse of the notes below them. Alternative: 120 px (the 4x3 chart has 164 px today). A higher minimum collapses more 3-row widgets with two notes.
2. **The one-line KPI format and truncation.** Chosen: `Low confidence · <note 1> · <note 2>`, one line in `caption`, the badge text in `text-default` and the notes in `text-subtle`, cut at the end with an ellipsis, the badge never cut before the notes (it comes first). Whether the badge needs an icon or a different treatment in that line is hers to say.
3. **Order of the badge and the notes.** Chosen: the badge first, so a narrow card shows it. Alternative: the notes first, the badge last.
4. **A tooltip that opens only when cut.** Chosen: the KPI line has a tooltip and a tab stop whenever it has a badge or is cut, and none otherwise (as the long reason of an error does). Alternative: always.
