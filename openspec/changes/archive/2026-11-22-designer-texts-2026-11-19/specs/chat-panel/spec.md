## MODIFIED Requirements

### Requirement: Message box

The box SHALL grow to 8 lines (160 px), then scroll. It SHALL have an arrow send button inside the field and show the source under it. The send button SHALL be filled like a primary `Button` (`surface-inverse`, arrow in `icon-inverse`, `surface-inverse-hover` on hover) while it can send. While the message is empty or only whitespace, or a turn is running, it SHALL carry `aria-disabled="true"` (not the `disabled` attribute, so it stays focusable), be filled `surface-inverse-disabled` with an arrow in `text-muted`, show `cursor: not-allowed`, and have no hover change, no press scale and no icon gesture; a click or Enter on it SHALL send nothing. Its tooltip SHALL NOT say "Send" while it is disabled: for an empty message it SHALL say "Type a request", and while a turn is running it SHALL say "Waiting for the answer" (when both hold, the empty message comes first). The reason text SHALL come from one function of the box's state, so a further reason can be added without changing the button. The placeholder SHALL stay `text-subtle`.

A person who can read the conversation but not send to it (a viewer, or an editor whose access to the dashboard or its source does not allow sending) SHALL see no box: in its place the panel footer SHALL show the line "You can view this conversation but can’t send messages." (with a typographic apostrophe, U+2019, in "can’t").

#### Scenario: A long message

- **WHEN** the person types ten lines
- **THEN** the box is 160 px high and scrolls, and the send button stays inside the field

#### Scenario: A viewer

- **WHEN** a viewer opens a dashboard that has a conversation
- **THEN** the panel shows the log, no box named "Message to Ask AI" and the line "You can view this conversation but can’t send messages."

#### Scenario: An empty box

- **WHEN** the message box is empty, or holds only spaces and line breaks
- **THEN** the send button has `aria-disabled="true"`, its fill is `surface-inverse-disabled`, its tooltip says "Type a request", and clicking it or pressing Enter in the box calls nothing

#### Scenario: A turn is running

- **WHEN** a turn is running and the box holds a message
- **THEN** the send button has `aria-disabled="true"`, looks disabled, its tooltip says "Waiting for the answer", and clicking it or pressing Enter sends nothing; the text stays editable

#### Scenario: Focus reaches the disabled button

- **WHEN** the person tabs to the send button of an empty box
- **THEN** it takes focus, shows the focus ring, and its tooltip "Type a request" is shown

#### Scenario: A message is typed

- **WHEN** the person types a character that is not whitespace
- **THEN** the button has no `aria-disabled`, its fill is `surface-inverse`, it darkens to `surface-inverse-hover` on hover, and its tooltip says "Send"

#### Scenario: No hover or gesture while disabled

- **WHEN** the pointer is over the disabled send button
- **THEN** its fill does not change, it does not scale while pressed, and its icon does not move

