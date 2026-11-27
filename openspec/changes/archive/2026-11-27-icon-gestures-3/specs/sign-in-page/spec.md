## MODIFIED Requirements

### Requirement: Field behaviour

The `PasswordField` and the button SHALL behave as follows.

- **Focus.** A focused field SHALL have a `border` of `accent-fill` and a ring of `accent-wash`, changing over `fast`.
- **Show and hide.** An eye button inside the field SHALL switch the token between hidden and shown. It SHALL carry `aria-pressed`, the icon SHALL be the eye of `PasswordField` (one `eye` with a slash that is drawn when the token is shown and erased when it is hidden, over `fast`), and keyboard focus SHALL stay in the field (the button does not take focus away on a pointer press).
- **Caps Lock.** While the field has focus and Caps Lock is on, the line "Caps Lock is on." SHALL show under it. It SHALL go when the field loses focus or Caps Lock turns off.
- **Busy.** While the request runs the button SHALL show the `loader-circle` spinner (one turn per second) and the label "Signing in…", and the form SHALL carry `aria-busy="true"`. The button SHALL NOT take a second submit.
- **Error.** On a `401` the field SHALL be in `error`; the error text SHALL appear with a 4 px shift (`base`, `enter`) and carry `role="alert"`. The token SHALL be selected, so typing replaces it. The field SHALL NOT shake.
- **Cleared on edit.** The error SHALL go as soon as the person edits the field.
- **Trimming.** Spaces at the start and end of the token SHALL be cut before sending.
- **Autofill.** Browser autofill SHALL stay allowed (no `autocomplete` trick); the `:autofill` state SHALL be styled as `surface-default`, so no yellow or blue fill shows in either theme.
- **Hover.** A control's hover SHALL use `motion-duration-hover` with `standard`.

#### Scenario: Focus ring

- **WHEN** the field gets keyboard focus
- **THEN** its border computes to `accent-fill` and a ring of `accent-wash` shows

#### Scenario: Show and hide keeps focus

- **GIVEN** focus is in the field
- **WHEN** the eye button is pressed by the pointer and then by Space after Tab
- **THEN** `aria-pressed` toggles, the input `type` toggles between `password` and `text`, the icon changes, and after the pointer press `document.activeElement` is still the input

#### Scenario: Caps Lock

- **WHEN** the field has focus and a key event reports Caps Lock on
- **THEN** "Caps Lock is on." shows under the field; when focus leaves, it goes

#### Scenario: Busy

- **GIVEN** the session call has not answered
- **WHEN** the person submits
- **THEN** the button reads "Signing in…" with a spinner, the form has `aria-busy="true"`, and a second press sends nothing

#### Scenario: Wrong token

- **WHEN** the call answers `401`
- **THEN** the field is in `error`, "That token was not accepted." has `role="alert"`, the token text in the input is selected, and the form does not move sideways

#### Scenario: Error clears on edit

- **GIVEN** the error shows
- **WHEN** the person types one character
- **THEN** the error text and the `error` state are gone

#### Scenario: Trimming

- **WHEN** the person submits "  T  "
- **THEN** the call carries `Bearer T`

#### Scenario: Autofill

- **WHEN** the browser autofills the field
- **THEN** the field's background computes to `surface-default` in both themes
