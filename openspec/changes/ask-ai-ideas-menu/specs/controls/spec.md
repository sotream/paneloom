## ADDED Requirements

### Requirement: The lightbulb gesture (1 of 3)

`lightbulb` SHALL have an icon gesture in `styles/icon-motion.css`, under the rules of "Icon gestures, third set": the glass of the bulb (the first path) redraws from the base upwards, by its dash (`pathLength="1"`, from a dash offset of 1 to 0, starting at the base), while the two short base strokes stay still.

#### Scenario: Plays on hover

- **WHEN** the Ideas `IconButton` is hovered on a device with hover
- **THEN** the glass path draws once from the base up over `motion-duration-gesture`, and the two base strokes do not move

### Requirement: The lightbulb gesture (2 of 3)

It plays once, over `var(--motion-duration-gesture)` with `var(--motion-ease-standard)`, when the control around the icon is hovered or takes keyboard focus, inside `@media (hover: hover)`; never on load, never in a loop; not when the control is `:disabled` or `aria-disabled="true"`; none under reduced motion (a matching `animation: none` rule).

It SHALL play on both the Ideas `IconButton` and the "More ideas" `Button`.

A halo, a scale pulse and an opacity flicker are not used.

#### Scenario: More ideas

- **WHEN** the "More ideas" `Button` takes keyboard focus
- **THEN** the same gesture plays once

### Requirement: The lightbulb gesture (3 of 3)

The motion table of `docs/design-system.md` and the Storybook story `Motion / Icon gestures` SHALL get the row for `lightbulb`.

#### Scenario: Nothing when disabled, on touch or under reduced motion

- **WHEN** the control is `aria-disabled="true"`, or the device has no hover, or `prefers-reduced-motion: reduce` is set
- **THEN** no animation runs on `lightbulb`

#### Scenario: Documented

- **WHEN** the docs test runs
- **THEN** `docs/design-system.md` and the `Motion / Icon gestures` story list `lightbulb`
