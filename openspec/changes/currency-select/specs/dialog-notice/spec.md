## ADDED Requirements

### Requirement: Dialog type currency

`Dialog` SHALL take `type="currency"` (Figma 617:24338), used by the Currency dialog of `sources-screen`: 440 px wide (`size-dialog`), `role="dialog"`, a form with `dirty` like `upload` (Escape, Close and Cancel close it; the scrim only while `dirty` is false), initial focus on the element with `data-autofocus` (the currency trigger, a `button` that "the first field" would not find), Cancel first and the primary action last in the footer.

#### Scenario: The currency type

- **WHEN** a `currency` dialog with a `data-autofocus` trigger is opened, made dirty, and its scrim is clicked
- **THEN** it has `role="dialog"`, `aria-modal="true"`, a width of 440 px at 1440 px and of the viewport less 32 px at 375 px, focus started on the trigger, and the scrim click did not close it; Escape then closes it

#### Scenario: Stories

- **WHEN** the Storybook a11y check (axe) and the layout check run over the `currency` dialog story in the light and the dark theme
- **THEN** both pass with no new allowlist entry
