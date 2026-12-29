## Context

`.screen` is `max-width: 1400px; margin: 0 auto`; `.canvas-layout--push` adds 400 px of padding inside it whether or not the inspector covers the canvas. `rowLines` breaks a row as soon as one widget is under its minimum in proportion.

## Decisions

Designer decisions from [#1271](https://github.com/sotream/paneloom/issues/1271) (her comment: points 1 and 2 need no drawing, the numbers are the design).

### 1. The canvas on a wide screen

**Decision**
- The canvas gives up only the width that the inspector really covers. Here it is 0.
- The canvas is at most 1920 px wide instead of 1400.
- It starts at the left, next to the chat, as the list pages do. It is not centred.

**Why:** The empty space was at the right while the widgets got narrower. With the chat at the left, a centred canvas leaves two empty strips.

**Rejected:** No limit: on 3440 px a bar and its value stand too far apart. Keeping 1400: half of the screen is empty.

At 1440 px nothing changes: the canvas is 1052 px there.

### 2. A row that no longer fits

**Decision**
- A row keeps its proportions while every widget has its minimum width (KPI 200, chart 300, table 320).
- When it cannot, the widgets share the row equally.
- Only when equal widths don't fit either, the row breaks into two lines.
- The saved layout does not change.

**Why:** Opening a panel should not make the page longer when there is room.

**Rejected:** Breaking the row at once, as today.

## Engineering decisions

- **1920 includes the page's 24 px padding**, as 1400 does today (canvas 1352 then, 1872 now).
- **Covered width in CSS:** move the 400 px from `.canvas-layout--push` to the flex row, `.dash-page:has(.canvas-layout--push) { padding-right: 400px }`, with its transition. The page (`flex: 1 1 0; max-width: 1920px`) then shrinks only by what it has to. No measuring in script.
- **Push threshold** is unchanged (the page maximum was never the smaller term); remove `SCREEN_MAX` from `pushFrom`.
- **Equal widths apply per line** of an already broken row too: one rule for every line.
- **Resize of an equally drawn row** keeps its handles, so the person can drag back; the stored `w` can change while the drawing stays equal.
- The existing scenario "Tablet and phone" changes: at 800 px "Leads total" and "Leads per month" now share a line.

## Open Questions

1. "At most 1920 px wide": the page with its padding (canvas 1872, default) or the canvas itself (page 1968)?
2. On a new dashboard with no chat panel, a 3440 px window now shows the start screen centred in the left 1920 px, not in the window. Default: yes, "it starts at the left"; the alternative is to keep the start screen centred in the window.
