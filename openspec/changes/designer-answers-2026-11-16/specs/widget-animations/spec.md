## MODIFIED Requirements

### Requirement: Widget appears

A widget that becomes ready SHALL fade in and rise 4 px over `--motion-duration-base` with `--motion-ease-enter`. Widgets that became ready in the same frame SHALL start `--motion-stagger` apart in layout order, with at most five positions (the delay is the position, at most 4, times `--motion-stagger`: 240 ms at most); later widgets start with the fifth. A widget that becomes ready later SHALL start without delay.

#### Scenario: Six widgets ready together

- **WHEN** six widgets become ready in the same frame
- **THEN** the first starts at 0, the next four at 1, 2, 3 and 4 staggers, and the sixth at 4 staggers

#### Scenario: A widget refreshes

- **WHEN** a widget with content runs again
- **THEN** it does not play the appear animation
