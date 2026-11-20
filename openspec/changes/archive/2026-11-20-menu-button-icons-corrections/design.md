# Design

## Decisions

4. **`Menu trigger="button"` draws a chevron after its label** (*revised 20 Nov by the designer; was: no change to `Menu`*). A `button` trigger always opens a menu, the `text` and `avatar` triggers already draw their chevron, and the Figma Add source button has one; the caller cannot pass a `Button` to `Menu`, so the trigger draws `ChevronDownIcon` itself, as a `trailingIcon` would. No new prop.
