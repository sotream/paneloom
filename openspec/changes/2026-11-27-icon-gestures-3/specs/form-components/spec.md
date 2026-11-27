## MODIFIED Requirements

### Requirement: PasswordField

`PasswordField` SHALL be a `TextField` whose value is masked: a native `input type="password"`, never a text input styled with CSS. It SHALL take every prop of `TextField` except `type`, SHALL require `autoComplete` with no default (`current-password` for a password that is being entered, `new-password` for one that is being chosen, `off` for a secret that is not an account password such as a connection URL or an access token), SHALL set `spellCheck={false}`, `autoCapitalize="off"` and `autoCorrect="off"`, and SHALL show an `IconButton` inside the field at its right end (28 px, `space-1` from the edge, the input's right padding making room for it) with the accessible name "Show password" while the value is masked and "Hide password" while it is shown; the name swaps and the button carries `aria-pressed` (the eye is a real toggle, and the sign-in screen's eye is this one). The icon is one `eye` with a separate slash across it (the line `m2 2 20 20`, a path with `pathLength="1"`), not the Lucide `eye-off`, whose outline is broken: showing the value draws the slash and hiding it erases it backwards, over `var(--motion-duration-fast)` with `var(--motion-ease-standard)` (at once under reduced motion), with a gap beside it that is a mask, so it is the button's own colour in every state. While the slash is hidden its whole dash, round caps included, is outside the path, so nothing is drawn (a zero-length dash would leave a dot). The hover gesture is a blink, once: the eye's outline closes and opens (it scales in y to a thin line and back about its centre), with the rules of the icon gestures (hover or keyboard focus of the button, `var(--motion-duration-gesture)`, `@media (hover: hover)`, none when disabled, none under reduced motion) and the toggle rule of `controls` (no replay while the pointer or focus is still on the button after a press). A `noun` prop (default "password") SHALL replace the word in both names ("Show token"). The button is a tab stop after the input. Showing the value SHALL change the input to `type="text"` and nothing else. The reveal SHALL NOT be kept: it ends (back to `type="password"`) when focus moves to an element outside the field and its button, when the enclosing form is submitted, and when the component unmounts; it is component state only and SHALL NOT be written to storage, the URL or any attribute. The value SHALL NOT be in the DOM anywhere but the input's own value: not in a label, a tooltip, a message, a `title`, a `data-` attribute or a live region.

#### Scenario: Masked by default

- **WHEN** a `PasswordField` is rendered with the value `pw-canary`
- **THEN** the input has `type="password"`, `autocomplete` as passed, and the button's name is "Show password"

#### Scenario: Reveal and hide

- **WHEN** the button is pressed, and then pressed again
- **THEN** the input is `type="text"`, the button is named "Hide password" with `aria-pressed="true"` and the slash drawn, and then the input is `type="password"` again with "Show password", `aria-pressed="false"` and the slash erased; the input keeps its value and focus returns to the button

#### Scenario: The reveal does not last

- **WHEN** the value is shown and focus moves to the next field, and in another run the form is submitted, and in a third the component unmounts and mounts again
- **THEN** in each case the field is masked

#### Scenario: Focus inside the field does not end it

- **WHEN** the value is shown and focus moves from the input to the button and back
- **THEN** the value stays shown

#### Scenario: The value is only in the input

- **WHEN** the value `pw-canary` is typed and shown and hidden
- **THEN** `document.body.innerHTML` does not contain `pw-canary` except through the input's `value` property, and no attribute of any element holds it

#### Scenario: Autocomplete is required

- **WHEN** a `PasswordField` is written without `autoComplete`
- **THEN** the type check fails

#### Scenario: The noun

- **WHEN** `noun` is "token"
- **THEN** the names are "Show token" and "Hide token"

#### Scenario: Blink on hover

- **WHEN** the pointer enters the eye button on a device with hover
- **THEN** the eye's outline runs the blink once; after a press it does not run again until the next hover or focus; a disabled field, and reduced motion, have none
