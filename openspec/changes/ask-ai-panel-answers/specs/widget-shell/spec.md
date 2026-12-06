## MODIFIED Requirements

### Requirement: Peek

`WidgetShell` SHALL accept `peek?: boolean`. While `peek` is true, the shell SHALL show a 2 px `border-strong` border drawn inside (the 1 px border plus a 1 px inset `box-shadow`), with no change of size, body or header. `peek` SHALL combine with every state, `low_confidence` included (the designer's answer to "peek in any state", #867), and keep the dashed style in `low_confidence`. `selected` SHALL win over it, and it SHALL win over hover.

`peek` SHALL add no ARIA and SHALL NOT move focus. It SHALL change over `--motion-duration-fast` with `--motion-ease-standard`. Nothing moves, so the transition is the same under `prefers-reduced-motion: reduce`.

`peek` is separate from the highlight wash (`highlight`), and both can show at once.

The canvas SHALL set `peek` on the widget whose chat change row has the pointer or keyboard focus, and only while it has it, and for about 1 s after a click or Enter on the row (see "A click on a row scrolls to its widget" of `chat-panel`). The stylesheet SHALL use token variables only.

#### Scenario: Peek

- **WHEN** `peek` is true in state `ready`
- **THEN** the computed border is 2 px of `--color-border-strong` and the widget's box is the same size as without it

#### Scenario: Peek is not selection

- **WHEN** `peek` is true and `selected` is false
- **THEN** Edit is not pressed, there is no resize handle and the border is not `text-default`

#### Scenario: Reduced motion

- **WHEN** the stylesheet is read for `prefers-reduced-motion: reduce`
- **THEN** the peek border still changes over `--motion-duration-fast`, and no rule for it uses `transform`

#### Scenario: Peek in low confidence

- **WHEN** `peek` is true in state `low_confidence`
- **THEN** the border is 2 px `border-strong` and keeps its dashed style
