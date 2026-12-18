## MODIFIED Requirements

### Requirement: The Source line and reduced motion

Under `prefers-reduced-motion: reduce` the "Source: <name>" line of "A source change in the chat" SHALL have its final box (height and margin) in the first frame it is laid out, with the answer above it, and SHALL only fade in, `opacity` 0 to 1 over `motion-duration-fast`. It SHALL NOT animate height, margin, `transform` or clipping. Nothing SHALL move while a turn works, when the answer replaces it, or for 1 s after. Normal motion is unchanged.

#### Scenario: Nothing moves under reduced motion

- **GIVEN** `prefers-reduced-motion: reduce` and an editor on a dashboard that never had a widget
- **WHEN** a request is sent that is answered with a question or a text, and the answer settles
- **THEN** from the first frame that shows the working dots to 1 s after the answer replaces them, no element moves more than 2 px between two frames, including the frame where the answer replaces the working line, the log's `scrollTop` does not change except to stay at its end, the line's box height is the same from the first frame it exists, and its `opacity` goes from 0 to 1 over `motion-duration-fast`

#### Scenario: Normal motion keeps the growing line

- **GIVEN** no reduced-motion preference
- **WHEN** the latest answer settles and the Source line appears
- **THEN** the line grows from height 0 over `motion-duration-reveal`, as before

## ADDED Requirements

### Requirement: The working row reserves the Source line

Under `prefers-reduced-motion: reduce`, while a turn works and its answer will carry a Source line (the condition that shows it), the working row SHALL hold an empty box with `aria-hidden="true"`, as high as the Source line with its margin (42 px). The answer SHALL replace it with no change in height. The box sits between the working line and the message box, so under reduced motion the working line stands 42 px higher while it waits. Normal motion SHALL NOT have the box.

#### Scenario: The box is there while waiting

- **GIVEN** `prefers-reduced-motion: reduce` and a turn that is working, with a source to choose on a dashboard that never had a widget
- **THEN** the working row has an empty box hidden from assistive technology, as high as the Source line, and the request bubble does not move when the answer replaces the row

#### Scenario: No Source line, no box

- **GIVEN** `prefers-reduced-motion: reduce` and a working turn whose answer will not carry a Source line, or no reduced-motion preference
- **THEN** the working row has no such box
