## Context

Part 2 of 3 of [#867](https://github.com/sotream/paneloom/issues/867). Figma: page "Dashboard & Ask AI", frames "Ask AI · answer with changes", "· clarify & remove". Components: `ChatChangeRow`, `ChatPanel`. Her text wins over the frames.

## Decisions

### Designer decisions ([#867](https://github.com/sotream/paneloom/issues/867), items 11 to 19)

**Decision (11): an answer with changes has no steps after it.** Text, the change rows, then "Fixed an invalid answer before saving." only when `repaired` (own line, `caption`, `text-subtle`, no icon), then the actions line: "Version N" (`label`, `text-muted`, opens History) and Undo, an IconButton ghost `undo-2` with the tooltip "Undo", only on the latest change.
Why: none stated.
Rejected: steps after the answer.

**Decision (12): change rows are `ChatChangeRow`, no border.** Type icon 16 (`icon-muted`; KpiCard `hash`, LineChart `chart-line`, BarChart `chart-bar`, DataTable `table-2`, Filter `funnel`, several widgets in one row `layout-grid`), title (`body`), action word (`label`, `text-muted`): "added", "changed" (`replaced`), "removed". `FunnelIcon` is added to the catalogue.
Why: none stated.
Rejected: none stated (the bordered row with "Added" is what it replaces).

**Decision (13): low confidence shows the assumption.** A second line under the title with the assumption itself (`caption`, `text-muted`, up to two lines), the same text as the widget's Hint; no warning icon, no warning colour.
Why: none stated.
Rejected: a warning icon and a warning colour.

**Decision (14): row hover, focus, peek and click.** Hover and focus: `surface-hover`, radius control, 6 px wider than the text on each side (negative margin, the text does not move); focus also gets the ring. Hover and focus peek the widget on the canvas in any state. Click or Enter scrolls the canvas to the widget and holds the peek about 1 s; it does not select the widget. A Filter row peeks its FilterTrigger: 2 px in its own `border-control`.
Why: none stated.
Rejected: selecting the widget on click.

**Decision (15): a gone widget makes an inert row.** A row whose widget is no longer on the dashboard keeps its icon and text but does not react to hover, focus or click.
Why: none stated.
Rejected: none stated.

**Decision (16): rhythm.** Each turn is a group; 10 between the request and the answer, 6 inside the answer, 24 between turns. The person's bubble is `surface-sunken`; the AI answer is plain text with no frame or mark.
Why: none stated.
Rejected: a frame or a mark for the AI answer.

**Decision (17): clarify.** Options stay Button s secondary, wrapping; under an open question the placeholder is "Or type your answer".
Why: none stated.
Rejected: none stated.

**Decision (18): the removal proposal.** Rows are ChatChangeRow with no action word; the button "Remove N widgets" (Button s secondary, no red) only under the latest answer; an older proposal keeps its rows with no button and no mark; no Dismiss.
Why: none stated.
Rejected: a red button; Dismiss; a mark on an older proposal.

**Decision (19): after Apply.** Rows get "removed" and go inert (15), then "Version N" and Undo, as for any change. Backend: keep the version number with the proposal message after Apply.
Why: none stated.
Rejected: none stated.

### Engineering decisions

- **How the server learns the version of an applied removal.** Apply is today an ordinary `PUT` of the dashboard without the removed widgets. The panel adds `appliesMessageId` (the proposal message id) to that `PUT`; the server sets `version` on the message in the same transaction. One write, no new route, no race with a reload. A `PUT` without it is unchanged.
- **Peek is set by the canvas**, as today; a click sets the same prop for about 1 s with a timer that is cleared on the next peek and on unmount. Scrolling uses `scrollIntoView({ block: "nearest" })`, with `behavior: "auto"` under reduced motion.
- **A row stays `.pl-summary__row`** so the surface-hover selector list of `theme-tokens` stays true; the negative margin is on the row, its padding supplies the 6 px.
- **The Hint text** is taken from the same function the canvas uses for the widget's Hint, from the widget on the shown dashboard.
- **Rows read the live dashboard** for "gone" and for the assumption; the stored change (title, type, action) is not changed.
- **Undo moves to `IconButton`**; the guard that only the latest change has Undo stays (`m.version === record.version`).

## Open questions

1. **A row of several widgets.** She names the `layout-grid` icon "several widgets in one row" but not when a row stands for several widgets. Today a change is one widget. Default: the icon is available (`ChatChangeRow` accepts an array of types) and nothing groups rows yet.
2. **What "History" is.** "Version N opens History." Default: the dashboard's Version history (page header menu), opened without a preselected version.
3. **Existing lines.** The line "Looked at N of M tables" (`selection`), the "Pinned fields were put back" lines and "Undone"/"Removed" words are not in her list. Default: they stay where they are in the answer, in `caption` and `text-subtle`, after the rows, and "Undone" replaces the Undo button in `label` and `text-muted`.
4. **After Undo of an applied removal.** The widgets are back, so the rows are live again. Default: the rows react again, the button "Remove N widgets" does not come back (a proposal is applied once), and the actions line shows "Undone".
5. **Which assumption.** A widget may have several assumptions; the Hint on the canvas shows one. Default: the same text the Hint shows. A widget that stops being low-confidence stops showing it in the row (live state).
6. **"Remove 1 widget".** She gives "Remove N widgets". Default: "Remove 1 widget" for one.
7. **Clarify and scope.** If a widget is selected and a question is open, two placeholders compete ("Describe a change to this widget" and "Or type your answer"). Default: "Or type your answer" wins while the question is open.
8. **Row padding.** She gives the 6 px beside the text, not the vertical padding. Default: 6 px above and below (the old measure), no border.
9. **Peek after click when the pointer stays.** Default: the peek stays while the pointer or focus is on the row, and for about 1 s after it leaves or after a click, whichever is later.
10. **Order with change 1.** Until change 1 is built, the running turn still shows the one step from `ChatSteps`; this change removes steps from settled answers only.
