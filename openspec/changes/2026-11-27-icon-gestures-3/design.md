## Context

Read on `main` (18f64d95), against the issue #543 description, the Designer's comment of 26 Nov, the Engineer's comment and the Designer's reply with the `table-2` correction. Where the comments differ from the description, the comments win.

Lucide is pinned at 1.72.0. Parts of an icon are found by their place in its SVG, as in sets 1 and 2 (the `Motion / Icon gestures` story shows a Lucide update that reorders them).

## Decisions

1. **Gesture rules are those of sets 1 and 2.** Once, on hover or keyboard focus of the `IconButton`, `Button` or `MenuItem` around the icon; `var(--motion-duration-gesture)` and `var(--motion-ease-standard)`; inside `@media (hover: hover)`; none when `:disabled` or `aria-disabled`; none under reduced motion (a matching `animation: none`); only the icon's own parts move; `overflow: visible` and `transform-box: view-box` on the parts that leave the box. A test keeps every hover rule paired with its reduced rule.

2. **The set 3 gestures** (each is a keyframe on the icon's parts):

   | Icon | Gesture |
   | --- | --- |
   | `plug-zap` | the plug pushes in (the plug parts move up-right and back), the bolt flashes once (opacity dips and returns, one stagger later) |
   | `play` | nudges forward (right) and returns |
   | `pause` | the two bars close in (each moves 1.5 px towards the middle) and return |
   | `upload` | the arrow rises (the mirror of `download`: up 2 px and back); the tray stays |
   | `link` | the two links pull apart and snap back (the mirror of `spread`) |
   | `x` | a quarter turn about the centre, like `plus` |
   | `chevron-left`, `chevron-right` | nudge 2 px in their direction and back |
   | `arrow-up` (chat send) | lifts 2 px and returns |
   | `arrow-up-narrow-wide`, `arrow-down-wide-narrow` | the arrow steps 2 px in its direction (up, down) and returns; the bars stay |
   | `table-2` | the grid lines redraw one after another: the header line (`M3 9h18`) first, then the vertical line (`M9 3v18`), `--motion-stagger` apart (`stroke-dashoffset` from 1 to 0 on `pathLength="1"`); the frame stays. NOT "rows appear" |
   | `database` | the middle disk hops (the `M3 12A9 3 0 0 0 21 12` arc rises 2.5 px and returns) |
   | `file-text` | the text lines appear one after another (three lines, a stagger apart) |
   | `layout-grid` | the four cells pulse one after another (scale 0.88 and back, clockwise from the top left) |
   | `mail` | the flap opens slightly (the `m22 7-8.991 5.727…` flap lifts 1.5 px and tilts, and returns) |
   | `webhook` | the nodes light one after another (the three circles dip in opacity and return, a stagger apart) |
   | `check` inside a button | the tick redraws (`stroke-dashoffset` 1 to 0) |
   | `pin-filled` (unpin) | the pin pulls up 1.5 px and returns, the pair of the pin's press |
   | `chart-column` | the bars grow one after another from the baseline (`scaleY` from 0, a stagger apart) |
   | `chart-line` | the line draws itself from left to right (`stroke-dashoffset`) |

   Icons that are not controls (a check in a list, `JobState`, the loader, pause as a state) stay still: the gesture class is added by the icon component, and the components used as status icons are not the ones that carry it (a check in a list is `CheckIcon` without a button; see decision 8).

3. **The toggle rule.** A toggle has a hover gesture for the icon shown now, and the change animation on press. The hover gesture never previews the press (no gesture is the press animation run early). After a press the new icon does not play its hover gesture while the pointer or the focus is still on the button: `IconButton` takes `quietAfterPress` (default: `true` when `pressed` is defined, so Pin and the other real toggles follow the rule at once; the theme toggle and the table toggle pass it). After a click it sets `data-quiet` on the button; every hover gesture rule has `:not([data-quiet])`; the attribute is removed on `pointerleave`, `pointerenter` and `blur`, so the next gesture comes on the next hover or focus. An animation in progress at the press is cut, so the press animation is alone on the icon.

4. **Theme toggle.** Hover: with the sun, the rays turn slightly (the eight ray paths rotate 20 degrees about the centre and back); with the moon, it rocks (rotate -12 degrees and back about the centre). The press keeps its turn (`turn`: `pl-icon--turn-in`). The comment at the top of `icon-motion.css` says so.

5. **Password eye.** Today the two icons `eye` and `eye-off` cross-fade. The #543 description (21 Nov) asks for one `eye` with a separate slash drawn across it, because Lucide's `eye-off` has a broken outline: the slash is the line `m2 2 20 20` with a `surface`-coloured stroke 2 px wider under it for the gap (the colour of the field, `--color-surface-default`), drawn with `stroke-dashoffset` over `fast` when the value is shown and erased backwards when it is hidden. The press keeps that; the hover gesture is a blink: the lid closes and opens (the eye's outline path `scaleY` 1 to 0.1 and back about its centre line, and the pupil with it). The designer's comment of 26 Nov says "the press keeps the slash being drawn and erased"; the repository still has the cross-fade, so this change builds the slash too (the description of #543 asks for it and nothing else did). The names, `aria-pressed` and the reveal rules of `PasswordField` do not change; `EyeIcon` and `EyeOffIcon` stay exported (the sign-in screen and tests use them).

6. **`tableToggle` and `TableChartIcon`.** `tableToggle` is `{ table: boolean; chart: "BarChart" | "LineChart"; onClick: () => void }`: `table` says which view is shown now, `chart` which chart icon the widget has. The shell writes the label and the tooltip ("Show as table" while the chart is shown, "Show as chart" while the table is) and renders an `IconButton` with no `pressed`, so no `aria-pressed` and no wash; the icon is `TableChartIcon` with `table` and `chart`. The shell still does not know which widget it is on beyond the chart type it is given.

   `TableChartIcon` takes `glyph` (`"table"` or `"chart"`, the state it shows: the shell passes `"table"` while the chart is shown, since the button names the action) and `chart`. It is one custom SVG (lucide-react icons cannot morph into each other), `viewBox` 24, `stroke-width` 2, round caps and joins, `fill="none"`, `currentColor`. Each animated part has `pathLength="1"` and is drawn or hidden by `stroke-dashoffset`. The brief says `stroke-dasharray: 1 1`; measured in Chrome, a dashed stroke is rasterised differently from a solid one (the bars came out darker by about 30 of 255 along their whole length), so a part that is drawn is the plain solid path, and the dash (1.02 and 1.02, a hair longer than the path so that a drawn dash has the path's own caps) is used for a part that is hidden and while it moves, as keyframes (`pl-morph-draw`, `pl-morph-erase`) started by `data-morph`, not as a transition. Parts: `axis` `M3 5v14a2 2 0 0 0 2 2h14` always drawn; `stub-top` `M3 5V3` and `stub-right` `M19 21h2` only in the chart state; `cap` `M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2` and `grid` `M3 9h18`, `M9 3v18` only in the table state; `bars` `M8 17v-3`, `M13 17V5`, `M18 17V9` (column) or `line` `M7 13l3-3 4 4 5-5` (line) only in the chart state, the bars drawn from the baseline up. The stubs are 2 px: with them the chart state is Lucide's `chart-column` / `chart-line` axis (`M3 3v16a2 2 0 0 0 2 2h16`), and without them the axis and the cap are the table's rounded frame. At rest each state has the geometry of its Lucide icon; the bottom-right corner of the table state has no axis end past the arc. Compared in Chrome at 16 px (1x to 3x) with Lucide's own icon, the pixels are not byte for byte equal: Lucide draws one `rect` and one axis path, the icon draws separate paths, and anti-aliasing differs on the edge pixels where they meet (at most 73 of 255 on at most 176 pixels; at 240 px no pixel differs by more than 93 and none by more than 128). A test checks the geometry; the numbers are in the pull request.

   The morph runs over `--motion-duration-gesture` for each leg (the Designer tunes the speed in Storybook), the legs apart by the keyframe's own offsets and `--motion-stagger`: table to chart: the cap erases and the grid retracts, then the stubs draw and the bars grow one stagger apart (or the line draws); chart to table: the bars (line) and stubs go first, then the cap and the grid draw back. All durations, delays and curves are motion tokens (`test/motion.test.ts` stays green). The state is driven by `data-glyph` on the SVG; a state that changes after the first render runs the transition, the first render is at rest. Under reduced motion the icon swaps with no morph (the parts change at once; no transition).

   The hover gestures of the chart icons `chart-column` (bars grow one after another) and `chart-line` (the line draws) are on the Lucide icons used elsewhere in the app and are also on the chart state of `TableChartIcon`; `table-2`'s (grid redraw) is on the table state. The hover gesture plays on the shown state only (decision 3).

7. **Inspector buttons.** `AlertBell` `pressed` becomes `expanded`; `WidgetShell` `editPressed` becomes `editExpanded` (still defaulting to `selected`, as `editPressed` did, so the shell's own stories do not change); a new `inspectorId` prop on the shell puts `aria-controls` on Show query, Edit and the bell. `InspectorPanel` takes `id` (default `INSPECTOR_PANEL_ID`, exported, `"pl-inspector"`: there is one inspector on a page). `IconButton` passes the native `aria-expanded` and `aria-controls` through (`ShowQuery` passes them in both of its forms; `AlertBell` takes `expanded` and `controls`). `.pl-icon-button[aria-expanded="true"]` has the wash and `icon-default`, as `[aria-pressed="true"]` has. `aria-controls` naming an id that is not in the DOM while the panel is closed is allowed for a disclosure. Nothing else in the widget header uses `accent-wash`.
8. **"Check inside a button".** The only tick inside a button is the `Check` of `CopyButton`'s "Copied" state; every other `CheckIcon` is the current item of a list or menu, a step done, a notice tone: a status, which stays still. So `CheckIcon` takes `gesture` (default false: the class `pl-gesture--check` is added only then) and `CopyButton` passes it. The tick redraws (`stroke-dashoffset` 1 to 0 over the gesture duration).
9. **`PinFilledIcon`** gets the `pin-up` gesture (the pair of the pin's press). **`CloseIcon`** gets `x`'s quarter turn: the `Dialog` close button and the scope chip already use it, and the `InspectorPanel` close button, which drew the Lucide `X` itself, now uses it too.

## Risks

- Part selection by `nth-child` depends on Lucide's order; the story and the tests that compare each Lucide icon with the component's markup catch a Lucide update.
- Decision 3 cuts a running gesture at a press; that is on purpose, and only for toggles.
- `aria-controls` to a missing id: valid for `aria-expanded="false"`; the accessibility check (axe) runs on the stories and tells.
