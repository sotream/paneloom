## MODIFIED Requirements

### Requirement: States

The shell SHALL support the states `ready`, `loading`, `assembling`, `error`, `slow`, `empty` and `low_confidence`, taken as given. `ready` SHALL show exactly one body. `loading` SHALL show a ProgressBar on top and a centred StateMessage. `slow` SHALL be as `loading` with the elapsed time and a footer action "Cancel query". `assembling` SHALL show the header skeleton, a Skeleton block as the body and a footer with the progress status and step count. `error` and `empty` SHALL show a start-aligned StateMessage and one footer action each: "Retry" for `error` (an optional `errorAction` replaces it with another `secondary` button, and `null` leaves the footer out), "Widen to last 90 days" for `empty`. `low_confidence` SHALL show the body, a dashed `border-strong` frame and a footer Hint with the assumption text. Every footer action SHALL be at the right and SHALL be a `secondary` Button, except the action of `error`, which SHALL be a `ghost` Button of size `s` with a leading icon: `sparkles` for "Ask AI to fix" (an `errorAction`), `rotate-cw` for "Retry". There is no primary button inside a widget. The footer action of `slow` ("Cancel query") and of `empty` stay `secondary`. `ready` and `loading` SHALL have no footer. Show query SHALL never be in the footer.

#### Scenario: Footer action variant

- **WHEN** the state is `error`
- **THEN** the footer has one "Retry" button of the variant `ghost`, size `s`, with the `rotate-cw` icon, and no `primary` button exists in the shell
- **WHEN** the state is `empty` or `slow`
- **THEN** its footer button is `secondary`, as before

## ADDED Requirements

### Requirement: The reason of an error is always visible

In the `error` state the reason (the StateMessage text, `errorMessage` or the column or heavy-query text of `canvas`) SHALL always be visible in the widget, never only in a tooltip. It SHALL be at most two lines; when it is longer, the second line SHALL end with "…" and a tooltip SHALL hold the whole reason (it opens on hover and on keyboard focus of the text, which is focusable only when it is cut). The reason is also the accessible text of the alert, whole.

#### Scenario: A long reason

- **WHEN** an error widget's reason needs three lines at the widget's width
- **THEN** two lines show, the second ends with "…", and a tooltip shows the whole reason on hover and on focus

#### Scenario: A short reason

- **WHEN** the reason fits in two lines
- **THEN** it shows whole, with no "…" and no tooltip
