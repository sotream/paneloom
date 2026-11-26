## ADDED Requirements

### Requirement: The password eye blinks on hover and draws its slash on press

The eye of `PasswordField` SHALL be one `eye` icon with a separate slash across it (the line `m2 2 20 20`, a `pathLength="1"` path drawn by `stroke-dashoffset`), with a `--color-surface-default` stroke 2 px wider under the slash for the gap (Lucide's `eye-off` has a broken outline, so it is not used for the button). Showing the value SHALL draw the slash and hiding it SHALL erase it backwards, over `var(--motion-duration-fast)` with `var(--motion-ease-standard)`; under reduced motion the slash changes at once. The hover gesture SHALL be a blink: the lid closes and opens once (the eye's outline scales in y to a thin line and back about its centre, the pupil with it), with the rules of the icon gestures (hover or keyboard focus of the button, `var(--motion-duration-gesture)`, `@media (hover: hover)`, none when disabled, none under reduced motion) and the toggle rule of `controls` (no replay while the pointer or focus is still on the button after a press). The accessible names, the swap of "Show password" and "Hide password", and the reveal rules of `PasswordField` do not change. `EyeIcon` and `EyeOffIcon` stay exported.

#### Scenario: Slash drawn and erased

- **WHEN** the button is pressed to show the value, and again to hide it
- **THEN** the slash goes from hidden to drawn, and then back to hidden, and the eye itself stays

#### Scenario: Blink on hover

- **WHEN** the pointer enters the eye button on a device with hover
- **THEN** the eye's outline runs the blink once; after a press it does not run again until the next hover or focus

#### Scenario: Still when disabled and under reduced motion

- **WHEN** the field is disabled, or the person prefers reduced motion
- **THEN** the eye does not blink
