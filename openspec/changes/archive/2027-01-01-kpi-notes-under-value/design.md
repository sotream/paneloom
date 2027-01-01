## Context

Designer's comment of 1 Jan 2027 in [#1280](https://github.com/sotream/paneloom/issues/1280#issuecomment-8283421118), the answer to question 1 of 31 Dec. Figma file `PTD-Components`, nodes read for this change: 1141:20799 (light) and 1141:21264 (dark).

Today `KpiCard` draws the badge and most notes as one line in the change row (`KpiLine`, with a tooltip) and the unusual-rows notes as `footnote` under it.

## Decisions

The designer's blocks, copied from [#1280](https://github.com/sotream/paneloom/issues/1280#issuecomment-8283421118).

**Decision**
- All notes of a KPI leave the change row and go to their own place under it, up to two lines. The card stays 160 px high.
- The card shows the most important note. The others are behind a button at the end of the change row: "+1 note", "+2 notes". It opens a popover with all notes, the first one too, one per line. Click, Enter or Space opens it; Esc or a click outside closes it.
- Order: rows left out, low confidence with its reason, partial period, unusual rows, missing values, repeated records. Two notes about rows left out are both shown, joined with " · ".
- A note longer than two lines is cut at the end and the button opens the whole text. If it is the only note, the button says "Full note". The number of rows is at the start of the note, so it is never cut.
- One note that fits has no button.
- With a ThresholdMeter there is room for one line, not two. The rest works the same, and the button is at the end of the meter's row.
- This replaces "A KPI's low-confidence badge and notes are one line" and the part about the note in "The change is never cut by the note". The dashed frame stays.

**Why**
- A cut note does not say whether the number can be trusted, and a tooltip is easy to miss.
- Rows left out come first because they change what the number means. Low confidence is also visible from the dashed frame.
- With the note out of the change row, the sparkline gets its room back.

**Rejected**
- A taller card: one KPI with three notes makes the whole row taller.
- A smaller text.
- The button under the note: two lines of text already fill the 160 px.

## From the frames

| Part | Value |
|---|---|
| Note | `caption` 11/14, `text-subtle`, full width of the card, 4 px under the change row |
| "Low confidence" in the note | `text-default`, then " · " and the reason in `text-subtle` |
| Button | text only, `label` 12/16, `text-muted`, underlined, 8 px after the change |
| Popover | `surface-popover`, 1 px `border-default`, radius 6, padding 12, 8 px between notes, 248 px wide, text `label` 12/16 `text-default` |
| Body at 160 px | no padding above the value; 32 value + 8 + 16 change + 4 + 28 note = 88 px of the 102 px under the header |
| Sparkline | beside the value and the change only; under 48 px left, no line and no dot |

The frames have no `ThresholdMeter`, no hover or focus of the button and no card narrower than 248 px.

## Engineering decisions

- **Room in 160 px.** `.pl-shell__body` has 8 px above and 20 px below, which leaves 74 px: the note would have one line. At 2 rows a KPI body has 0 above and at most 14 below. The value moves up 8 px, as in the frame. With a meter the content is 32 + 8 + 32 + 4 + 14 = 90 px, which is why it has one line. Higher cards keep the shell's paddings.
- **The popover.** The existing `Popover` (`PopoverPanel.tsx`), as `MergedMarker` uses it: top layer, 4 px under the button, its shadow kept because it floats over other widgets. Only its border, width and scroll are set for this use. `MergedMarker` itself also opens on hover and focus, so it is not reused.
- **Cut or not.** Measured on the note at its full line limit, before the button is placed. Otherwise "Full note" could wrap the row, shorten the note and change the answer.
- **Order in one place.** `data-notes.ts` returns a KPI's notes in order, with the ones about rows left out as one group; `KpiCard` only shows them. The note of [#1305](https://github.com/sotream/paneloom/issues/1305) joins that group when it is built; this change does not specify it.
- **Rows that are 0 or less.** Her order does not name this note. It keeps its place relative to missing and repeats (first for an average, last for a sum), which does not conflict with her order.
- **Long requirement.** "KpiCard" is far over 500 characters and is not restated: the new requirement says what it replaces, as earlier changes did.

## Open questions

Each has a default, which the specs use.

1. **Low confidence with no stored reason** (older dashboards). Default: the sentence used today, "The model was unsure about this widget. Check the query before relying on it." Option: only "Low confidence".
2. **The change and the button do not fit in one row** (a narrow card). Default: the button goes to its own line under the change, and the note has one line. Option: hide "vs Sep".
3. **The meter's row has no room for the button.** Default: the limit text is cut with an ellipsis; the marker still shows the limit. No dashboard draws a meter today, only Storybook.
4. **More notes than today.** A KPI drops its third data-quality note now. Default: no limit on a KPI, because the popover lists all notes. Option: keep two.
5. **Tab away from the open popover.** She names Esc and a click outside. Default: it also closes when focus leaves, and on a second press, as the merged-value popover does.

Questions 2 and 3 of 31 Dec (Switch thumb, Ideas labels) were not answered: their defaults stay and nothing changes here.
