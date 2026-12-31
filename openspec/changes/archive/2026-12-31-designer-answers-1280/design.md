## Context

Designer's answers in [#1280](https://github.com/sotream/paneloom/issues/1280), comment of 31 Dec 2026. Figma file `PTD-Components`; nodes read for this change: Switch 377:4092, FileDrop 378:4083 and 378:4064, StateMessage 139:32, KPI note 1106:20527 and 1106:20530, source page 1106:24925, Ideas 1020:24563.

## Decisions

The designer's blocks, copied from [#1280](https://github.com/sotream/paneloom/issues/1280).

**Decision: not in the mockups**
- **Card tooltips:** our Tooltip instead of the browser's one, for time, lock and source. No extra tab stops: the link of the card is described by the full time, "Restricted" and the source name.
- **Source tooltip:** only when the name is cut. When the card has keyboard focus and the name is cut, the tooltip shows by itself.
- **Rows dialog:** yes, the table header stays while scrolling. At 400 px Keep and Exclude stay side by side; they stack only if they do not fit.
- **Merge values, nothing found:** "No values match “xyz”." In a narrow window the dialog takes the full width with 16 px margins, and "2 selected" goes above the buttons.
- **Value rules, narrow window:** the table scrolls sideways and the actions stay pinned at the right, as in Activity.
- **Excluded rows at 700 and 400 px:** fine, keep the widths. The pinned cell needs an opaque background and a 1 px border-default line at its left, and every column must be reachable by scrolling.
- **Choices list:** no border, as in the mockup. The lines between the rows stay.
- **Report menu:** yes, icons as in the Alerts menu: pause / play, send for Send test, rotate-ccw for Run history, and mail for Preview email.
- **"Connect database…":** yes, keep it. The frame is old.
- **Focus on the start screen:** one ring. The field shows its ring only while the text input has focus; on a button only the button does. The same in the chat panel.
- **⋯ on the source page:** the same menu as on the card of that source in Sources, with the same rules for roles and types. After Delete source, go to Sources.

**Decision: mockup and build differ**
- **Widget error:** centred, as in the mockup.
- **KPI note before a decision:** the full text on its own line, like the note after Exclude.
- **"N rows dated after today" on a KPI that does not read the date:** show it when another widget on the same dashboard reads that date column.
- **Idea lamp while the AI waits:** keep the lamp. 1115:20447 lost it by mistake.
- **Switch:** as in Figma: thumb 12 px and its disabled colours.
- **After Replace file:** "Updated 2 h ago" with the time of the replacement, on the card and in the header of the source page. Before that, "Uploaded …". This needs a stored time.
- **Merge card:** radius 8 and the header and spacing of the rows card, with the spellings in mono chips with a border. Step 2 of Merge values has the same chips.
- **FileDrop:** texts and icons from Figma. The error is only inside the zone, not repeated under the field.
- **Ideas menu:** 13/20, up to 378 px or the space above the field, whichever is smaller.
- **Merge step 2 and the Replace file labels:** 8 px, keep yours.
- **Dates:** keep yours, no current year. The full date is in the tooltip.
- **Dashboards and Sources:** keep yours. The 1200 px frames are out of date.

**One change to #1264**
- The question about unusual rows comes before the spelling cards. Now it waits until no spelling card is left.

**Why**
- Exclude changes the number on every KPI of that table, so the card has to say so before the click.
- A note says whether a number can be trusted, so it must be readable without hover. In a column like due_date future dates are normal, so the note is not shown everywhere.
- Unusual rows change totals and averages. Different spellings only split a bar.
- A 256 px ideas menu hides the Tables section.

**Rejected**
- A tab stop for each tooltip: four stops on every card.
- A separate set of actions on the source page.
- "Uploaded" with the first date after a replacement: fresh data looks old.

## Already as decided (no work)

"Connect database…" (`messages.ts` `SOURCE_ACTION_CONNECT`), the 8 px label gap (`form.css` `.pl-field`), dates without the current year (`date-formats` "The year"), Dashboards and Sources without a maximum width (`app-navigation` "Page widths"), the sticky header of the rows dialog (`ui.css` `.finding-rows th`; now also in the spec), 16 px dialog margins (`dialog-notice` "Dialog shell"). The designer updates the old frames.

## Engineering decisions

- **Long requirements.** A few living requirements are far over 500 characters ("Switch", "FileDrop", "States", "A source card", "What a finding card shows"). They are not restated: a short new requirement says what it replaces, as earlier changes did.
- **Card description.** `aria-describedby` on the card's link points to one visually hidden element with the full time, "Restricted" and the source name. `MiddleText` reports whether it cut the text; `Tooltip` has `open` for the keyboard case, but `open` ignores Esc today, so the card drops it on Esc until the next focus. `Tooltip`'s anchor must keep passing clicks on to the link.
- **One menu.** The items, dialogs and their state move from `Sources.tsx` to `source-actions.tsx`, used by both screens. The page takes its row for the menu from `GET /sources`, for an admin only: `GET /sources/{id}` has no `dashboardCount` by `sources-api`, and the dialogs need it. No route changes.
- **Stored time.** `createdAt` keeps its meaning and orders the list, so the time is a new column. The migration fills it from `audit`, where each replacement already has a row; without that, every file replaced before the upgrade would read "Uploaded". Audit rows that are gone leave it null.
- **Header time.** The page wrote a plain date ("Uploaded 12 Dec"). "Updated 2 h ago" is relative, so both words use the relative time there, as on the card.
- **KPI and dates.** `executeWidget` has the saved dashboard, so it passes the date columns other widgets read on that table to `unusualRows`, which uses them only for a `KpiCard` that reads none. At most one more aggregate per KPI run, inside the run's time. A `Filter` does not count, as in the chat's detection. A KPI on the canvas gets the note on its next run after such a widget is added.
- **KPI note.** The existing `footnote` of `KpiCard` takes every `unusual` note, not only the excluded ones. The inline KPI is 160 px high: check two wrapped lines at 207 px.
- **Order in the chat.** The two calls after a turn swap places. An undecided rows question is not repeated, so the next turn reaches the spellings. The `??` also saves the model call for synonyms in a turn that asks about rows. No prompt changes.
- **FileDrop.** While a file is over the zone the normal content stays in the layout, unseen and without pointer events, with the drop text over it: the height does not jump and no child leaves under the pointer (which would lose a `dragleave`). `useAlertLine` goes with the error line.
- **One ring.** `.pl-msgbox__field:focus-within` becomes `:has(.pl-msgbox__input:focus)`; the `data-landing` override needs the same strength.
- **Pinned cells.** The columns stay fixed, so the table scrolls below a known window width; the left line is in that media query. Value rules loses its rules for narrow columns and wrapped actions.

## Open Questions

Each has a default that the specs follow.

1. Rows question and spelling card: one per turn, rows first (default), or both after the same turn, rows above?
2. FileDrop title when no file was read (none chosen, several dropped): no title, the reason in its place (default), or her own text?
3. The result of Replace file started on the source page: stay and show the Notice under the header (default), or go to Sources?
4. The line at the left of a pinned cell also in Value rules (default: yes, both tables of the page). Alerts, Reports and Activity stay without it.
5. 13/20 in the ideas menu is `body`, weight 400 (default), as the source menu, or medium?
