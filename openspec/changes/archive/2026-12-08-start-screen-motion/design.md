## Context

Designer issue [#869](https://github.com/sotream/paneloom/issues/869). Her text wins. The numbers below are from the issue text, not from the prototype. Related: [#867](https://github.com/sotream/paneloom/issues/867) / PR #868 (`ask-ai-panel-states`), which defines the working line and the failure behaviour referenced here.

## Decisions

### Designer decisions ([#869](https://github.com/sotream/paneloom/issues/869))

**Decision (1): the request goes first.** On send the request goes to the server at once, before the motion starts; the motion never waits for the answer and never depends on it.
Why: stated in the issue (the motion is decoration, the request is the work).
Rejected: none stated.

**Decision (2): an early answer or error waits for the motion.** An answer that arrives before the motion ends is shown after it ends. An error the same: the motion finishes, then the error shows in the panel and the request goes back into the field (as in #867, item 8).
Why: stated in the issue.
Rejected: none stated.

**Decision (3): once per dashboard.** Only the switch from the start screen plays it; later requests do not.
Why: stated in the issue.
Rejected: none stated.

**Decision (4): only the chat travels.** Everything else appears or leaves where it is.
Why: stated in the issue ("the one thing that travels in a change of mode").
Rejected: none stated.

**Decision (5): the start content leaves.** 0 to 200 ms (`motion-duration-base`, `motion-ease-exit`): illustration, heading, line and idea cards fade out and move up 8 px. The source trigger inside the field fades out in 160 ms; the composer has no source.
Why: stated in the issue.
Rejected: none stated.

**Decision (6): the panel and the name.** 0 to 640 ms (`motion-ease-emphasized`): the Ask AI panel slides in from the left, translateX -340 to 0. The dashboard name moves right with it: the same element, not re-rendered.
Why: stated in the issue.
Rejected: none stated.

**Decision (7): the line under the name.** The line (source, "Updated just now") is there from the start, moves with the name and is drawn in over the first 360 ms, as in (10).
Why: stated in the issue.
Rejected: none stated.

**Decision (8): the request becomes the first bubble.** 0 to 800 ms (`motion-ease-emphasized`). The text never disappears: it lifts out of the field (at about 22% of the time it sits 44 px above the field, the bubble fill appears), then the bubble travels to its place. The box moves and resizes smoothly; the text does not reflow mid-flight: the one-line text cross-fades into the text already set at the bubble's final width (the one line fades out at 25 to 50%, the wrapped text fades in at 30 to 60% of the time).
Why: stated in the issue (the text must not jump or reflow).
Rejected: none stated.

**Decision (9): the field travels to the composer.** 80 to 800 ms (`motion-ease-emphasized`), bottom left. Only the container moves and resizes; type, icons and the send button keep their size. The bubble and the field travel together as one piece and settle apart.
Why: stated in the issue.
Rejected: none stated.

**Decision (10): small text is drawn in.** Left to right with a soft edge: a mask, linear gradient black 25% to transparent 75%, `mask-size` 400%, position 100% to 0%, over `motion-duration-reveal` (620 ms) with `motion-ease-reveal`; the line under the dashboard name over 360 ms with the same ease. It applies to every text that appears in place in these transitions (answer 3 below). It starts while the chat is still landing: the placeholder "Ask for a change" at 420 ms, "Visible to everyone with access to this dashboard." at 460 ms, "Working on your request" (dot and text together) last, at 720 ms.
Why: stated in the issue (no stop between the flight and the details; the last one is what happens now).
Rejected: switching small text on (stated: "drawn in, not switched on").

**Decision (11): reduced motion.** No movement; the start content fades out and the end state fades in, `motion-duration-fast` each.
Why: stated in the issue.
Rejected: none stated.

**Decision (12): history starts at the composer.** The Ask AI conversation is anchored to the bottom, next to the field, as in messengers: the first bubble sits just above "Working on your request" and the field. A long history behaves as now (newest at the bottom, scrolls up). The message list aligns to the end of the panel (`justify-content: flex-end` or equivalent). Figma ChatPanel `state=conversation` and the chat screens are updated. It applies always, not only on the switch.
Why: stated in the issue (as in messengers).
Rejected: none stated (the top-anchored list of today goes).

**Decision (13): tokens** (Figma `motion` collection; in the export of 6 December, so none is interim). `motion-duration-transition` 800 ms (a change of mode on one screen); `motion-ease-emphasized` `cubic-bezier(0.22, 1, 0.36, 1)` (the one thing that travels); `motion-duration-reveal` 620 ms and `motion-ease-reveal` `cubic-bezier(0.4, 0, 0.2, 1)` (small text drawn in at the end).
Why: stated in the issue.
Rejected: none stated.

### Engineering decisions

**E1: the Web Animations API with a FLIP measure, not CSS alone.** The positions of the field, the bubble and the name depend on the layout of the two screens, so the code measures the first rect (the start screen) and the last rect (the dashboard layout), then runs `element.animate()` with a `transform` from the inverted delta to none. Reason: the end positions are not known to CSS; a CSS transition would need hard-coded offsets. Duration and easing come from the tokens, read with `getComputedStyle` (a test fails on a literal). `Animation.finished` is the "motion ended" signal for rule 2. Rejected: CSS keyframes with fixed offsets (break on any layout change); a motion library (no new dependency).

**E2: one element, two layouts.** The dashboard name keeps one React element across both layouts (same key, same parent) so it is moved, not re-rendered. The field and the first bubble are the same: the field's box is measured, a bubble element is created at the field's rect and animated to its slot; the field element animates to the composer's rect while the composer's own field is hidden until the animation ends, then swapped without a visible change. Only the container moves; contents are not scaled (no `scale`), so type and icons keep their size.

**E3: the bubble text cross-fade.** Two text layers inside the bubble: the one-line text at the field's width and the text set at the bubble's final width. The box animates `width` and `height` (this is a resize the issue asks for; it is the only place that does) while the layers cross-fade by opacity at 25 to 50% and 30 to 60%. Neither layer reflows during the flight. The second layer is `aria-hidden` and removed at the end, so a screen reader reads one message.

**E4: the request first, the answer held.** The send handler fires the request before it starts the animation. Results (a turn update, an error) are written to state as today but the panel shows them only after `finished`, through one "motion done" gate; with no motion (reduced, replay, narrow) the gate is open. The first request's store (`POST /api/v1/dashboards`) is part of "the request".

**E5: once per dashboard.** A flag on the first send from the start screen; it is not stored. A reload shows the dashboard with no motion.

**E6: reduced motion in one place.** The same gate: under `prefers-reduced-motion: reduce` no `transform` or `width` animation is created (the `reduced-motion` capability); opacity runs over `motion-duration-fast`.

**E7: tokens from the export.** The five tokens (`motion-duration-transition`, `motion-ease-emphasized`, `motion-duration-reveal`, `motion-ease-reveal`, `motion-stagger`) are in the export of 6 December; the code reads them with `getComputedStyle` and defines none. `pending-tokens.css` is not brought back. The export files are not edited.

**E8: the first-source transition shares the machinery.** The same Web Animations helper, the same mask draw and the same reduced-motion gate (E6) serve both transitions. The data step and the describe step are two states of one screen: the illustration and the name are the same elements and are not touched; the cards leave while the field and the ideas enter, so for 200 ms both steps are in the DOM, the leaving one `aria-hidden` and not focusable. Focus goes to the field at once (the describe step's rule); the motion does not delay it.

### Designer answers ([#869](https://github.com/sotream/paneloom/issues/869), 6 December)

Her defaults are right for the narrow window (the sheet follows the reduced-motion behaviour), the 360 ms line under the name (`motion-ease-reveal`) and a failed first save (the field does not travel back; the error shows after the motion and the text returns to the panel's box). The prototype's final settings: Send "D", Details "drawn left to right", Working "like the other details", History "starts at the composer". The 22% / 44 px point is in `bubbleFlight()` of the prototype; the spec keeps the numbers of her text.

**Decision (3, answered): which texts are drawn in with the mask.** The mask reveal (left to right, soft edge, `motion-duration-reveal`, `motion-ease-reveal`) is for every text that appears in place in these transitions: the three named, the line under the dashboard name (item 7, 360 ms) and, in the first-source transition, the new heading and line.
Why: one way for text to appear in both transitions; a plain fade next to drawn-in text reads as a different, harsher entrance.
Rejected: only the three texts.

**Decision (14): the first source is added.** After the Upload CSV / Connect database dialog closes with a new source, on the same screen, with no page change (the "data" step becomes the field with ideas, H10 to H11 of #523). Timeline: 0 to 200 ms the two source cards fade out and move up 8 px (`motion-duration-base`, `motion-ease-exit`), the second 30 ms after the first; 0 to 160 ms the heading and the line fade out (`motion-ease-exit`), then the new text is drawn in left to right as the small text of the send transition, the line 60 ms (`motion-stagger`) after the heading; 200 to 820 ms (`motion-duration-reveal`, `motion-ease-emphasized`) the field, with the new source chosen and the placeholder "e.g. revenue by month and the latest orders", fades in and rises 8 px; from 320 ms the idea cards one after another, `motion-stagger` apart, each like the field (620 ms, `motion-ease-emphasized`, up 8 px); the illustration and the dashboard name stay. Reduced motion: no movement; the cards fade out and the field with the ideas fades in, `motion-duration-fast` each.
Why: it is a change of content on one screen, not a change of mode; the one travelling movement is kept for the send transition, where the chat moves.
Rejected: an instant switch (the screen jumps under the closing dialog); the cards morphing into the field.

## Open questions

1. The issue says the new heading and line are drawn in "then", after the old ones fade out. The spec starts the heading at 160 ms (the end of the fade-out) and the line at 220 ms. Confirm the start.
2. Reduced motion of the first-source transition: the spec fades out the cards, then fades in the heading, line, field and cards together over `motion-duration-fast`. Confirm that the heading and line fade like the rest (she names the cards and the field with the ideas).
3. The first-source transition on a narrow window: the spec plays it as on a wide one (there is no panel or sheet on that screen). Confirm.
