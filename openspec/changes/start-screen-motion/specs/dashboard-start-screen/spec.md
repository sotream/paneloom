## MODIFIED Requirements

### Requirement: On send the page switches to the dashboard layout

Sending the first request from the start screen SHALL switch the page to the dashboard layout, before any answer: the Ask AI panel appears (expanded; on a narrow window the sheet opens) with the request as the first message of the person and, under it, the answer in progress with the working line of `chat-panel` ("Working on your request"); the start screen goes, the canvas shows no illustration and no line and waits for the first widgets; and the meta line appears under the title. While the first request runs the canvas SHALL stay empty, with no skeleton and no placeholder widget, and the meta line SHALL read "<source name> · building the first widgets" (the source named as in the meta line of a stored dashboard); when the first widgets arrive the meta line is the usual one (source, widget count, update time). The field SHALL be cleared on send, as for any later request. Focus SHALL move to the message box of the panel.

The switch SHALL be animated as one motion of `motion-duration-transition` (800 ms), under these rules:

- **The request first.** The request SHALL go to the server at once on send, before the motion starts. The motion SHALL NOT wait for the answer and SHALL NOT depend on it.
- **The answer after the motion.** An answer that arrives before the motion ends SHALL be shown after it ends, and not before. An error the same: the motion finishes, then the error shows in the panel and the text of the request goes back into the field, as below.
- **Once per dashboard.** Only this switch, from the start screen, SHALL play the motion. Later requests on the dashboard, and a reload of it, SHALL NOT.
- **Only the chat travels.** The panel, the dashboard name, the first bubble and the field move. Everything else appears or leaves where it is.

The timeline, in milliseconds from the send:

- **0 to 200** (`motion-duration-base`, `motion-ease-exit`): the start content (illustration, heading, line, idea cards) SHALL fade out and move up 8 px. The source trigger inside the field SHALL fade out over 160 ms. The composer has no source trigger.
- **0 to 640** (`motion-ease-emphasized`): the Ask AI panel SHALL slide in from the left, `translateX` from -340 px to 0. The dashboard name SHALL move to the right with it: the same element, not re-rendered. The line under the name (the source and "Updated just now") SHALL be present from the start, move with the name, and be drawn in over its first 360 ms (0 to 360 ms) with `motion-ease-reveal`, as the last item of this list.
- **0 to 800** (`motion-ease-emphasized`): the request SHALL become the first bubble. Its text SHALL never disappear: it lifts out of the field, at 22% of the time (about 176 ms) it sits 44 px above the field and the bubble fill appears, then the bubble travels to its place in the panel. The box SHALL move and resize smoothly and the text SHALL NOT reflow in flight: the one-line text cross-fades into the text already set at the bubble's final width, the one line fading out from 25% to 50% of the time (200 to 400 ms) and the wrapped text fading in from 30% to 60% (240 to 480 ms).
- **80 to 800** (`motion-ease-emphasized`): the field SHALL travel to the composer at the bottom left of the panel. Only the container SHALL move and resize; the type, the icons and the send button SHALL keep their size. The bubble and the field SHALL travel together, as one piece, and settle apart.
- **Small text is drawn in, not switched on**: every text that appears in place in this switch (the line under the dashboard name, the "Dashboards" back link above it, the placeholder, the caption and the working line, and no other) SHALL be drawn in left to right with a soft edge, by a mask (a linear gradient from black at 25% to transparent at 75%, `mask-size` 400%, position from 100% to 0%), over `motion-duration-reveal` (620 ms; the line under the name 360 ms) with `motion-ease-reveal`. The placeholder "Ask for a change" SHALL start at 420 ms, "Visible to everyone with access to this dashboard." at 460 ms, and "Working on your request" (the dot and the text together) last, at 720 ms. These run on past 800 ms, so the details follow the flight without a stop.

The "⋯" menu of a stored dashboard, which joins the header after the switch when the dashboard is stored, SHALL fade in over `motion-duration-fast` and SHALL NOT pop in. No element SHALL jump between two frames: in the fade the old header (the name at its place on the start screen) fades out where it was while the new one fades in over `motion-duration-fast`, and the field that leaves keeps the request, not its placeholder.

Under `prefers-reduced-motion: reduce` nothing SHALL move: no `transform`, no resize and no mask draw. The start content SHALL fade out and the end state (the panel, the name, the first bubble, the composer and its texts) SHALL fade in, each over `motion-duration-fast`. The request still goes first, and the answer and the error follow the same rules as above, with the motion being that fade.

On a narrow window, where the panel is a sheet, the switch SHALL follow the reduced-motion behaviour above (the designer's answer on #869): the start content fades out and the sheet with the end state fades in, with no movement.

If the request fails before anything is stored (the `POST /api/v1/dashboards` of a draft is refused, or the network fails before it answers), the page SHALL stay in the panel layout, the turn SHALL show the error and Retry as for any failed turn once the motion has ended, and the text of the request SHALL return to the panel's message box unless the person has typed something there since. The text also goes back to the tab's draft memory (`app-navigation`, "A new dashboard is a draft until its first request"). If the dashboard was stored and the turn then fails, the error shows as for any message and the box stays as it is.

The step label "Working on your request" SHALL be the label of the running step of every turn, in place of "Reading your request".

#### Scenario: The switch

- **GIVEN** a draft on "Shop"
- **WHEN** the person types "Revenue per month" and presses Enter
- **THEN** before any response arrives the page has the region "Ask AI" with the message "Revenue per month" and the step "Working on your request", the start screen is gone, the meta line is under the title, and focus is in the panel's message box, which is empty; when the motion has ended (800 ms) the message is in its place

#### Scenario: The canvas while the first request runs

- **GIVEN** a draft on "Shop" whose first request is running
- **THEN** the canvas shows no illustration, no skeleton and no widget, and the meta line under the title reads "Shop · building the first widgets"

#### Scenario: The store fails

- **WHEN** the first request's `POST /api/v1/dashboards` is refused
- **THEN** the panel stays, the turn shows the error and Retry, the panel's message box holds "Revenue per month" again, and the address is still `#/dashboards/new`; with the refusal arriving at 100 ms, the error is not shown before 800 ms

#### Scenario: Typed meanwhile

- **GIVEN** the first request is in flight and the person typed "Orders by status" in the panel's box
- **WHEN** the store is refused
- **THEN** the box still holds "Orders by status"

#### Scenario: The request goes before the motion

- **WHEN** the person sends the first request
- **THEN** the request reaches the server (the `POST` is observed) before the first frame of the motion, and the motion plays the same whether the answer takes 50 ms or 20 s

#### Scenario: An early answer waits

- **GIVEN** the server answers 100 ms after the request
- **WHEN** the first request is sent from the start screen
- **THEN** the answer is not in the panel at 700 ms and is in the panel after 800 ms

#### Scenario: The start content leaves

- **WHEN** the first request is sent
- **THEN** at 100 ms the start content has opacity below 1 and is shifted up by less than 8 px, and at 200 ms its opacity is 0 and it is 8 px up; the source trigger has opacity 0 at 160 ms

#### Scenario: The panel slides in

- **WHEN** the first request is sent
- **THEN** the panel is at `translateX(-340px)` at the start, between -340 px and 0 at 200 ms, and at 0 from 640 ms; the dashboard name is the same DOM element before and after, and has moved right by the end of the same 640 ms

#### Scenario: The first bubble

- **WHEN** the first request "Revenue per month" is sent
- **THEN** its text is visible in every sampled frame from 0 to 800 ms, at about 176 ms it is 44 px above the field and has a fill, the one-line text has opacity 0 at 400 ms and the wrapped text has opacity 1 at 480 ms, and at 800 ms the bubble is in the panel just above the working line

#### Scenario: The field travels

- **WHEN** the first request is sent
- **THEN** the field's box is unchanged at 80 ms and is at the composer's place at 800 ms, while the size of its text, icons and send button is the same in every frame

#### Scenario: Small text is drawn in

- **WHEN** the first request is sent
- **THEN** the line under the dashboard name has a mask position at 100% at 0 ms and 0% from 360 ms; the placeholder "Ask for a change" has a mask position at 100% before 420 ms and 0% from 1040 ms; "Visible to everyone with access to this dashboard." starts at 460 ms and ends at 1080 ms; "Working on your request" starts at 720 ms and ends at 1340 ms

#### Scenario: A narrow window

- **GIVEN** a window under the width where the panel is a sheet
- **WHEN** the first request is sent
- **THEN** no element has a `transform` animation or a resize, the start content fades out over 120 ms, and the sheet with the end state fades in over 120 ms

#### Scenario: No replay

- **GIVEN** the switch has played on a dashboard
- **WHEN** the person sends a second request, or reloads the page
- **THEN** no panel slide, no bubble flight and no field travel happens

#### Scenario: Reduced motion

- **WHEN** the first request is sent with `prefers-reduced-motion: reduce`
- **THEN** no element has a `transform` animation or a resize, the start content fades out over `motion-duration-fast` (120 ms) and the end state fades in over the same time, the request is sent first, and an early answer is shown after the fade


### Requirement: Accessibility of the start screen

The start screen SHALL be reachable and usable by keyboard alone, in the order: the title and the pencil button of the header, the cards of the data step or the field, its source trigger and the send button, then the idea cards. The heading of the start screen SHALL be an `h2` under the page's `h1` (the title). After the switch of "On send the page switches to the dashboard layout", focus SHALL be in the panel's message box and the person's message and the running answer are in the panel's polite live log, so a screen reader announces the answer when it arrives; the cross-fade copy of the bubble text SHALL be hidden from assistive technology, so the message is read once. Nothing on the start screen SHALL move under `prefers-reduced-motion: reduce` (the illustration is still; the cards have no hover motion other than the border colour, which changes at once); the only changes are the fades of the two transitions ("On send the page switches to the dashboard layout" and "The first source is added").

#### Scenario: Keyboard only

- **WHEN** a person on the describe step presses Tab from the pencil button
- **THEN** focus goes to the field, then the source trigger, then the send button, then each idea card in order

#### Scenario: The axe check

- **WHEN** the data step and the describe step are checked with axe in the light and the dark theme
- **THEN** there is no violation

## ADDED Requirements

### Requirement: The first source is added

When the dialog of "The data step" closes with a new source, the same screen SHALL become "The describe step" in place by one motion in which nothing travels, only fades, drawn-in text and an 8 px rise: the source cards leave, the new heading and line are drawn in, and the field and the idea cards come in, the cards `motion-stagger` apart. The illustration and the dashboard name SHALL stay unchanged. The times are those of the scenarios below, from the close of the dialog.

#### Scenario: The cards leave

- **GIVEN** the data step of an admin with no source
- **WHEN** a CSV file is uploaded and the dialog closes
- **THEN** from 0 to 200 ms (`motion-duration-base`, `motion-ease-exit`) the two source cards fade out and rise 8 px, the second starting 30 ms after the first: at 100 ms the first card has opacity below 1 and is up by less than 8 px, at 200 ms its opacity is 0 and it is 8 px up; the second card has its opacity at 1 at 30 ms and 0 at 230 ms

#### Scenario: The texts are drawn in

- **WHEN** the same dialog closes
- **THEN** the old heading and line fade out over 0 to 160 ms (`motion-ease-exit`) and have opacity 0 at 160 ms; the new text is drawn in by the mask of the send transition over `motion-duration-reveal` with `motion-ease-reveal`: the new heading has a mask position at 100% at 160 ms and 0% from 780 ms; the new line has a mask position at 100% at 220 ms and 0% from 840 ms; the new text is visible in no frame before 160 ms

#### Scenario: The field comes up

- **WHEN** the same dialog closes
- **THEN** from 200 to 820 ms (`motion-duration-reveal`, `motion-ease-emphasized`) the field has opacity 0 and is 8 px down before 200 ms, is in between at 500 ms, and has opacity 1 and no offset from 820 ms; its source trigger names the new source in every frame it is visible

#### Scenario: The idea cards follow

- **WHEN** the same dialog closes
- **THEN** with `motion-stagger` (60 ms) between them, the first idea card starts at 320 ms, the second at 380 ms, the third at 440 ms and the fourth at 500 ms, each up 8 px at its start and settled 620 ms later

#### Scenario: The illustration and the name stay

- **WHEN** the same dialog closes
- **THEN** the illustration and the dashboard name have the same position and opacity in every sampled frame, and the name is the same DOM element

### Requirement: Reduced motion and focus of the first source

Under `prefers-reduced-motion: reduce` the first-source motion SHALL have no `transform`, no rise and no mask draw: the source cards fade out and the new heading, line, field and idea cards fade in after them, each over `motion-duration-fast`. Focus SHALL be in the field as in "The describe step", and the motion SHALL NOT delay it.

#### Scenario: Reduced motion, the first source

- **WHEN** the dialog closes with a new source and `prefers-reduced-motion: reduce`
- **THEN** no element has a `transform` animation or a mask draw, the cards fade out over 120 ms and the field with the ideas fades in over 120 ms after that, and focus is in the field
