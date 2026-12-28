## Context

`reveal` in `screens/Dashboard.tsx` scrolls only for a click on a change row. A turn's changed ids already reach the canvas as `washed`. `mergeLayout` (`catalog/src/rows.ts`) applies any new-widget `w` other than the default as a "size asked for", so a model `w` of 12 makes a `[2, 10]` row that `rowLines` draws as two lines. In `kpi-card.css` the Delta and the note both shrink.

## Decisions

Designer decisions from [#1261](https://github.com/sotream/paneloom/issues/1261).

### 1. A new widget appears below the screen

**Decision**
- After an answer with changes, the canvas scrolls to the added or changed widget. The wash starts when the widget is in view.
- Several widgets: scroll to the topmost one, wash all of them.
- No scroll when that widget is already in view, or when the person scrolled the canvas while the AI was working.
- Nothing gets selected, and the focus stays in the message field.
- With reduced motion the canvas jumps instead of scrolling smoothly.

**Why:** without it the person thinks the request did nothing.

**Rejected:** selecting the new widget: selection changes where the next message goes, and "add another one" would be refused.

### 2. Two new KPI cards stand in two full-width rows

**Decision:** a new KPI card that joins a row of KPI cards shares it equally. A width of 12 from the model is not a size the person asked for.

### 3. The note hides the comparison on a KPI card

**Decision:** the change with its comparison ("vs Sep") is never cut. The note takes the width that is left, and goes to its own line when there is not enough.

## Engineering decisions

- **Scroll**: `scrollIntoView({ block: "nearest" })` with `scroll-margin-top` of the top bar's height on `.widget`; `nearest` already does nothing for a widget wholly in view. The page (window) is what scrolls.
- **"Scrolled while working"**: a `scroll` listener on `window` from the start of the turn (`conv.turn`). The chat log's own scroll does not reach `window`.
- **In view**: an `IntersectionObserver` (threshold 0.5) per widget gates `useHighlight`; no observer (jsdom) counts as in view. No timers and no `scrollend`.
- **KPI width**: ignore every answered `w` of a new KPI card joining a KPI row, not only 12: the designer's first sentence says it shares the row equally.
- **Note line**: CSS only (`flex-wrap`), no measuring. Row gap 0: a 160 px widget has a 74 px body, and value 32 + gap 8 + change 16 + note 14 = 70 fits.
- **Meter row** (threshold): unchanged; it has no comparison.

## Risks / Trade-offs

- A person who asks in words for a wide new KPI card gets an equal share; they can resize it, or ask again (a replaced widget's `w` is applied).
- Dashboards already stored with a `[2, 10]` row are not rewritten.

## Open Questions

- Should a new KPI card keep a width the person asked for in words ("a wide one")? Default: no, equal share.
- Widgets below the screen after a several-widget answer: wash each when it comes into view (default), or all at once with the topmost?
