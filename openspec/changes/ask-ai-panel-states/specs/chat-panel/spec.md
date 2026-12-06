## MODIFIED Requirements

### Requirement: Message box

The box SHALL grow to 8 lines (160 px), then scroll. It SHALL have an arrow send button inside the field. The panel SHALL NOT show the source as a chip, a "Source: <name>" line or any other text under or above the box: the source is shown in the meta line under the dashboard's title (`app-navigation`, "Dashboard page header"). A message box SHALL only be shown with a source chosen: a draft always has one while the person has a source (see "The source of a draft"), and with no source the start screen shows the data step and no box (`dashboard-start-screen`, "The data step").

The send button SHALL have three looks, set by the box's state:

- Empty (the message is empty or only whitespace): no plate, the arrow in `border-strong`. It SHALL carry `aria-disabled="true"` (not the `disabled` attribute, so it stays focusable), show `cursor: not-allowed`, and have no hover change, no press scale and no icon gesture; a click or Enter on it SHALL send nothing. Its tooltip SHALL say "Type a request".
- Something to send: a plate of `surface-action-soft` with the arrow in `icon-default`. On hover and on keyboard focus the plate SHALL be `surface-action-soft-hover` and the arrow SHALL lift 2 px and return (the arrow's own gesture). Its tooltip SHALL say "Send".
- A turn is running (the first request's store included): the button is Stop ("The Stop button").

The conversation of a dashboard that is still loading is not a turn: until it has loaded the button SHALL look as for an empty box, with `aria-disabled="true"` and the tooltip "Waiting for the answer", and send nothing. The reason text SHALL come from one function of the box's state, so a further reason can be added without changing the button. The design-system `MessageBox` SHALL have no `noSource` and no `source` prop (the no-source reason and its pending words of #523 go), and SHALL take an optional `leading` node drawn inside the field at its bottom left (the source trigger of the start screen) and an optional caption (absent on the start screen). The placeholder SHALL stay `text-subtle`. The old filled button (`surface-inverse`, `surface-inverse-disabled`, `surface-inverse-hover`) is gone from the message box.

A person who can read the conversation but not send to it (a viewer, or an editor whose access to the dashboard or its source does not allow sending) SHALL see no box: in its place the panel footer SHALL show the line "You can view this conversation but can’t send messages." (with a typographic apostrophe, U+2019, in "can’t").

#### Scenario: A long message

- **WHEN** the person types ten lines
- **THEN** the box is 160 px high and scrolls, and the send button stays inside the field

#### Scenario: A viewer

- **WHEN** a viewer opens a dashboard that has a conversation
- **THEN** the panel shows the log, no box named "Message to Ask AI" and the line "You can view this conversation but can’t send messages."

#### Scenario: An empty box

- **WHEN** a source is chosen and the message box is empty, or holds only spaces and line breaks
- **THEN** the send button has `aria-disabled="true"`, no plate, an arrow in `border-strong`, its tooltip says "Type a request", and clicking it or pressing Enter in the box calls nothing

#### Scenario: No source chosen

- **GIVEN** an editor with no source, and a message carried in the tab's memory from an earlier draft
- **WHEN** the editor opens `#/dashboards/new`
- **THEN** no message box is shown (the start screen shows the data step), nothing can be sent, and the carried message is still in the tab's memory for the next draft that has a source

#### Scenario: A turn is running

- **WHEN** a turn is running and the box holds a message
- **THEN** the send button is the Stop button (its tooltip and `aria-label` say "Stop"), the text stays editable, and pressing Enter in the box sends nothing

#### Scenario: Focus reaches the disabled button

- **WHEN** the person tabs to the send button of an empty box with a source chosen
- **THEN** it takes focus, shows the focus ring, and its tooltip "Type a request" is shown

#### Scenario: A message is typed

- **WHEN** a source is chosen and the person types a character that is not whitespace
- **THEN** the button has no `aria-disabled`, its plate is `surface-action-soft` with the arrow in `icon-default`, on hover the plate is `surface-action-soft-hover` and the arrow lifts 2 px and returns, and its tooltip says "Send"

#### Scenario: No hover or gesture while disabled

- **WHEN** the pointer is over the send button of an empty box
- **THEN** it has no plate and none appears, it does not scale while pressed, and its arrow does not move

#### Scenario: Keyboard focus on a button that can send

- **WHEN** the person tabs to the send button while there is something to send
- **THEN** the plate is `surface-action-soft-hover`, the arrow lifts 2 px and returns, and the focus ring is shown

#### Scenario: No source under the composer

- **WHEN** the panel of a dashboard on "Sales CRM" with widgets is open
- **THEN** the composer shows no "Sales CRM" chip and no "Source:" line, and the meta line under the title starts with "Sales CRM"

### Requirement: A stale conversation

A message sent from an older version of the dashboard SHALL answer `409` `version_changed` and change nothing. The panel SHALL then load the new version of the dashboard at once, so that the canvas shows what changed, and SHALL NOT send the message again by itself. It SHALL put the request back into the field (as "A request that did not reach a result comes back" says) and show, under the person's bubble, the text "The dashboard changed meanwhile, so your message was not sent. It’s back in the field." and a `Button` of size `s`, variant secondary, "Send again". "Send again" SHALL send the request of the bubble on the version the panel now holds ("Retry and Send again send the request of the bubble"). It SHALL NOT reload and send in one step.

#### Scenario: Two people

- **WHEN** a second person's change was stored after the panel loaded and the first sends a message
- **THEN** the canvas shows the new version, the panel says "The dashboard changed meanwhile, so your message was not sent. It’s back in the field.", the message is in the field, the person's bubble stays, and "Send again" is offered; nothing is sent until it is pressed

#### Scenario: Send again

- **GIVEN** the panel has shown the text above and loaded the new version
- **WHEN** the person presses "Send again"
- **THEN** the request is sent with the new version as its base, the field is cleared as on any send, and the working line is shown

## ADDED Requirements

### Requirement: The working line

While a turn is running (from the send until the answer or the failure, the first request's store included) the panel SHALL show, in the AI's place under the person's bubble, one status line: the working dots ("The working dots") and the words "Working on your request" in `label` (12/16) and `text-muted`. It SHALL NOT show made-up stages or a list of steps, and no single pulsing dot.

#### Scenario: The first seconds

- **WHEN** a turn starts
- **THEN** one line shows the three working dots and "Working on your request" in `label` and `text-muted`, with no counter and no list of steps

### Requirement: The working counter

From 5 s after the send the working line SHALL end with a counter, in `label` and `text-subtle` (the words stay `text-muted`),: "· 12 s", and from one minute "· 1 min 5 s" (minutes and seconds, no hours, no leading zero), updated every second. The counter SHALL be hidden from assistive technology, so that the polite live log does not read it on every tick.

#### Scenario: The counter

- **WHEN** the turn has run for 4 s, then for 12 s, then for 65 s
- **THEN** the line has no counter, then ends with "· 12 s" in `text-subtle`, then "· 1 min 5 s"

### Requirement: The local model line

When the model provider is `ollama` (`model.provider` of the settings), the panel SHALL show from about 10 s after the send a second line under the working line: "Using a free local model, so answers can take a while." in `caption` and `text-subtle`. It SHALL NOT be shown for an API provider, nor before 10 s.

#### Scenario: A local model

- **GIVEN** the provider is `ollama`
- **WHEN** the turn has run for 10 s
- **THEN** the second line shows in `caption` and `text-subtle`

#### Scenario: An API provider

- **GIVEN** the provider is not `ollama`
- **WHEN** a turn has run for 30 s
- **THEN** there is no second line

### Requirement: The field while the AI works

The field SHALL stay available while the AI works. Everything typed in it SHALL be one draft, and Enter SHALL do nothing (Shift+Enter adds a line). The Undo of the previous change SHALL be disabled while the AI works, with the tooltip "Wait for the answer".

#### Scenario: Typing while it works

- **WHEN** the AI works and the person types "also by month", presses Enter, then types more after Shift+Enter
- **THEN** the field keeps all of it as one draft with a line break, and nothing is sent

#### Scenario: Undo while it works

- **GIVEN** the latest answer has an Undo
- **WHEN** a turn is running and the person hovers or focuses Undo
- **THEN** it is disabled and its tooltip says "Wait for the answer"

### Requirement: The Stop button

While a turn runs the send button SHALL be a Stop button, shown whether or not the field holds text: the same plate as the send button with something to send (`surface-action-soft`, `surface-action-soft-hover` on hover and focus), the `SquareIcon` of 8 by 8 px with radius 1.5 in `icon-default`, and the tooltip and `aria-label` "Stop". On hover and keyboard focus the square SHALL shrink to 0.8 and return (it does not move under reduced motion).

#### Scenario: The Stop button

- **WHEN** a turn is running and the pointer is on the send button
- **THEN** it shows the 8 by 8 square in `icon-default` on `surface-action-soft-hover`, the square shrinks to 0.8 and returns, and the tooltip and `aria-label` say "Stop"

### Requirement: Stop ends the turn

Pressing Stop SHALL abort the request in flight (an `AbortController` on the `POST`; no endpoint is added, as closing the request already stops the model). The turn SHALL end as stopped, not as a failure: under the person's bubble the panel shows "Stopped. Nothing changed." in `body` and `text-muted` with no icon, and a Retry `IconButton` (`rotate-ccw`, tooltip and `aria-label` "Retry"). The panel then reloads the conversation once ("Stop after the version was stored").

#### Scenario: Stop

- **WHEN** a turn is running and the person presses Stop
- **THEN** the request is aborted, the working line goes, the person's bubble stays, and under it the panel shows "Stopped. Nothing changed." in `body` and `text-muted` and a Retry icon button with the tooltip "Retry"

#### Scenario: Retry after Stop

- **WHEN** the person presses Retry under "Stopped. Nothing changed."
- **THEN** the same request is sent again and the working line is shown

### Requirement: A request that did not reach a result comes back

A request that did not reach a result (after Stop, a failure, `version_changed`, or a first request whose dashboard was not created) SHALL go back into the field with the cursor at its end, unless the person typed there meanwhile: then nothing is overwritten. A request SHALL leave the field when sent, the first request on a new dashboard included. One that reached a result SHALL NOT come back.

#### Scenario: After Stop

- **WHEN** the person sends "revenue by plan", presses Stop and has typed nothing meanwhile
- **THEN** the field holds "revenue by plan" and the cursor is at its end

#### Scenario: Typed meanwhile

- **WHEN** the person sends "revenue by plan", types "and by month" while it runs, then presses Stop
- **THEN** the field keeps "and by month" and the stopped request does not replace it

#### Scenario: The first request fails to store

- **WHEN** the first request of a new dashboard fails before the dashboard is created
- **THEN** the request is back in the field and the Dashboards page lists no new dashboard

#### Scenario: The first request clears the field

- **WHEN** the person sends the first request on a new dashboard
- **THEN** the field is cleared at once, as for any other request

### Requirement: A failure looks like Stopped

A failed turn SHALL keep the person's bubble and show under it the `CircleAlertIcon` in `status-error` and the message in `body` and `text-default`; only the icon is red. The message SHALL say what to do. The messages are those of `messages.ts` (`modelFailure`, `CHAT_FAILED`, "That widget no longer exists."); no text is rewritten and no prompt text changes.

#### Scenario: An invalid answer

- **WHEN** the turn fails with an answer the model could not make valid
- **THEN** under the bubble the panel shows a red `circle-alert` and the text of `CHAT_FAILED` in `text-default`, and the request is back in the field

### Requirement: Retry only where trying again can help

A failed turn SHALL show the Retry `IconButton` (as in "Stop ends the turn") for an invalid answer, `provider_unreachable`, `provider_timeout`, a network failure (the request did not reach the server or the connection dropped), a server error (5xx) and `source_unreachable`. It SHALL NOT show it for `answer_cut_off`, `widget_not_found`, `remote_not_allowed` and the other source errors (a hidden column, a rejected query, a query that is too expensive): their message says what to change.

#### Scenario: Provider errors that can be retried

- **WHEN** a turn fails with `provider_unreachable`, and another with `provider_timeout`
- **THEN** each shows its text with the red icon and a Retry icon button

#### Scenario: A network failure or a server error

- **WHEN** a turn fails because the connection dropped, and another because the server answered 500
- **THEN** each shows its message with the red icon and a Retry icon button, and the request is back in the field

#### Scenario: Source errors

- **WHEN** a turn fails with `source_unreachable`, and another with a hidden column, a rejected query or a query that is too expensive
- **THEN** the first shows a Retry icon button; the others show their message with the red icon and no Retry

#### Scenario: Answer cut off

- **WHEN** the turn fails with `answer_cut_off`
- **THEN** "The answer was too long for the model and was cut off. Ask for less, or one thing at a time." shows with the red icon and no Retry, and the request is back in the field

#### Scenario: A widget that is gone

- **WHEN** the server answers `widget_not_found`
- **THEN** "That widget no longer exists." shows with the red icon and no Retry

### Requirement: The Settings link for a remote model

For `remote_not_allowed` an admin SHALL see "Settings" in the message as a link to Settings; a person who is not an admin sees the text with no link ("Ask an admin to allow remote models").

#### Scenario: A remote model that is not allowed

- **WHEN** the turn fails with `remote_not_allowed`
- **THEN** no Retry is shown; an admin sees "Settings" in the text as a link to Settings, and an editor sees the same text with no link

### Requirement: Stop after the version was stored

When the server had stored the version before the abort arrived, the panel's one reload of the conversation after Stop SHALL show the stored change as an ordinary answer (its text, rows and actions line) in place of "Stopped. Nothing changed.", and the request SHALL NOT come back into the field.

#### Scenario: Reload after Stop

- **GIVEN** the server stored the version just before the abort arrived
- **WHEN** the panel reloads the conversation after Stop
- **THEN** the answer shows as for any answer with changes, and the field is not refilled

### Requirement: The working dots

The working indicator SHALL be three dots of 4 px in `accent-fill`, 2 px apart, that fade in turn while the AI works (the way a messenger shows typing). Under reduced motion the three dots SHALL stay still. The same indicator is used by the working line and by the collapsed panel's button (`ask-ai-panel-scope`); one dot always means unread (`ask-ai-panel-scope`, "Collapse").

#### Scenario: The dots move

- **WHEN** the working line is shown
- **THEN** it has three 4 px `accent-fill` dots 2 px apart whose fade runs in turn, and no 8 px pulsing dot

#### Scenario: Reduced motion

- **GIVEN** the person prefers reduced motion
- **WHEN** the working line is shown
- **THEN** the three dots are drawn and do not animate

### Requirement: Retry and Send again send the request of the bubble

Retry (after Stop or a failure) and "Send again" (after `version_changed`) SHALL send the original request, the text of the person's bubble above them, and SHALL NOT take the text of the field. The field keeps what it holds: when it still holds exactly the request that came back, it is cleared as for any send; otherwise it is left as it is. What the person edited in the field goes with the send arrow only.

#### Scenario: Retry with an edited field

- **GIVEN** a turn "revenue by plan" was stopped, and the person changed the field to "revenue by month"
- **WHEN** the person presses Retry
- **THEN** "revenue by plan" is sent, and the field still holds "revenue by month"

#### Scenario: Send again with an edited field

- **GIVEN** `version_changed` brought the request back, and the person edited the field
- **WHEN** the person presses "Send again"
- **THEN** the request of the bubble is sent on the new version, and the edited field text stays in the field
