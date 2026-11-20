## MODIFIED Requirements

### Requirement: States

The shell SHALL support the states `ready`, `loading`, `assembling`, `error`, `slow`, `empty` and `low_confidence`, taken as given. `ready` SHALL show exactly one body. `loading` SHALL show a ProgressBar on top and a centred StateMessage. `slow` SHALL be as `loading` with the elapsed time and a footer action "Cancel query". `assembling` SHALL show the header skeleton, a Skeleton block as the body and a footer with the progress status and step count. `error` and `empty` SHALL show a start-aligned StateMessage and one footer action each: "Retry" for `error` (an optional `errorAction` replaces it with another `secondary` button, and `null` leaves the footer out), "Widen to last 90 days" for `empty`. `low_confidence` SHALL show the body, a dashed `border-strong` frame and a footer Hint with the assumption text. Every footer action SHALL be at the right and SHALL be a `secondary` Button: there is no primary button inside a widget. `ready` and `loading` SHALL have no footer. Show query SHALL never be in the footer.

#### Scenario: Footer action variant

- **WHEN** the state is `error`
- **THEN** the footer has one "Retry" button of the variant `secondary`, and no `primary` button exists in the shell
