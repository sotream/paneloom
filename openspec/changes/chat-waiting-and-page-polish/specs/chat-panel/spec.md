## MODIFIED Requirements

### Requirement: The Source line and reduced motion

Under `prefers-reduced-motion: reduce` the row of "Change source" SHALL have its final box (height and margin) in the first frame it is laid out, with the answer above it, and SHALL only fade in, `opacity` 0 to 1 over `motion-duration-fast`. It SHALL NOT animate height, margin, `transform` or clipping. Nothing SHALL move while a turn works, when the answer replaces it, or for 1 s after. Normal motion is unchanged.

#### Scenario: Nothing moves under reduced motion

- **GIVEN** `prefers-reduced-motion: reduce` and an editor on a dashboard that never had a widget
- **WHEN** a request is sent that is answered with a question or a text, and the answer settles
- **THEN** from the first frame that shows the working dots to 1 s after the answer replaces them, no element moves more than 2 px between two frames, including the frame where the answer replaces the working line, the log's `scrollTop` does not change except to stay at its end, the line's box height is the same from the first frame it exists, and its `opacity` goes from 0 to 1 over `motion-duration-fast`

#### Scenario: Normal motion keeps the growing line

- **GIVEN** no reduced-motion preference
- **WHEN** the latest answer settles and the Source line appears
- **THEN** the line grows from height 0 over `motion-duration-reveal`, as before

## ADDED Requirements

### Requirement: Change source stands alone

Under the latest answer there SHALL be no "Source: <name>" text: only the button "Change source" (ghost, size `s`, `chevron-down` at the right), under the answer's options, starting 8 px left of the answer so that its text is on the answer's axis. Everything "A source change in the chat" says of "the line" and "the line and the button" is true of the button alone; an error shows under it.

#### Scenario: Under a question

- **WHEN** "Change source" is offered under a question with options
- **THEN** the panel shows the options and then the button with a chevron, and no source name; the button's text starts where the answer's text does

#### Scenario: After a change

- **WHEN** the person chooses "CRM"
- **THEN** the meta line under the title names "CRM" and the chat shows no source name

### Requirement: Escape closes the sheet

Under 1024 px `Escape` pressed in the Ask AI sheet SHALL close it, unless a menu or a dialog takes the key.

#### Scenario: Escape

- **WHEN** the person presses Escape in the message box with no menu open
- **THEN** the sheet closes
