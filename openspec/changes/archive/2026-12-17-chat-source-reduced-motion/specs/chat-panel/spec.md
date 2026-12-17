## ADDED Requirements

### Requirement: The Source line and reduced motion

Under `prefers-reduced-motion: reduce` the "Source: <name>" line of "A source change in the chat" SHALL have its final box (height and margin) in the first frame it is laid out, together with the answer above it, and SHALL only fade in, `opacity` 0 to 1 over `motion-duration-fast`. It SHALL NOT animate height, margin, `transform` or clipping, and the answer, the log and the options SHALL NOT move while it appears. Normal motion is unchanged.

#### Scenario: Nothing moves under reduced motion

- **GIVEN** `prefers-reduced-motion: reduce` and an editor on a dashboard that never had a widget
- **WHEN** the latest answer settles and its bubble is first on screen with the Source line in it
- **THEN** from the first frame that has the answer bubble to 1 s later the line's box height is the same, the top of the answer bubble has the same position and the log's `scrollTop` does not change, and the line's `opacity` goes from 0 to 1 over `motion-duration-fast`

#### Scenario: Normal motion keeps the growing line

- **GIVEN** no reduced-motion preference
- **WHEN** the latest answer settles and the Source line appears
- **THEN** the line grows from height 0 over `motion-duration-reveal`, as before
