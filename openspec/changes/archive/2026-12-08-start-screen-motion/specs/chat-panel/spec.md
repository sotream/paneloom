## ADDED Requirements

### Requirement: The conversation sits at the composer

The message list of the Ask AI panel SHALL be anchored to the bottom, next to the message box, as in messengers (`justify-content: flex-end` or equivalent): with few messages the first one sits just above the working line of the turn ("The working line") and the message box, not at the top of the panel. A long history SHALL behave as before: the newest message at the bottom, the list scrolling up. This applies always, not only on the switch from the start screen.

#### Scenario: One message

- **GIVEN** a conversation of one message and its working line
- **THEN** the bottom of the working line is at the top of the message box (less the panel's padding), and the space is above the first message

#### Scenario: A long history

- **GIVEN** a conversation taller than the panel
- **THEN** the newest message is at the bottom, the list scrolls, and scrolling up shows the older messages

#### Scenario: Later requests

- **WHEN** a second request is sent on a stored dashboard
- **THEN** the list is still anchored to the bottom and the new message appears above the field
