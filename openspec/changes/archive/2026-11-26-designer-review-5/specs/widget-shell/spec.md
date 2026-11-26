## MODIFIED Requirements

### Requirement: Selection

`selected` SHALL be a boolean prop that combines with every state. When it is true:

- the border SHALL be 2 px `text-default`, drawn inside: the 1 px border plus a 1 px inset `box-shadow`, so the widget does not change size. The dashed style is kept in `low_confidence`;
- there SHALL be no ring;
- the Edit IconButton SHALL be `pressed`;
- an 8 px resize handle SHALL appear at the bottom right: `surface-default`, a 1 px `text-default` border, `radius-mark`.

The shell's border SHALL follow one ladder, the heavier step winning:

1. default: 1 px `border-default`;
2. hover: 1 px `border-strong`, colour only, for a person who can edit (`canEdit`), on pointer devices only (`hover: hover`), with the default cursor;
3. peek: 2 px `border-strong`, see "Peek";
4. selected: 2 px `text-default`.

Hover and peek SHALL change over `--motion-duration-fast` with `--motion-ease-standard`. In `assembling` the header SHALL stay the skeleton header without actions, selected or not, because there is nothing to show or edit before the query is done.

#### Scenario: Selected

- **WHEN** `selected` is true in state `ready`
- **THEN** the border colour is `text-default` with a 1 px inset `text-default` shadow, there is no ring, Edit has `aria-pressed="true"` and the handle is present
- **WHEN** `selected` is false
- **THEN** none of these is present

#### Scenario: The ladder

- **WHEN** one `ready` widget is shown at each step
- **THEN** the border is 1 px `border-default`, then 1 px `border-strong` (hovered, `canEdit`), then 2 px `border-strong` (`peek`), then 2 px `text-default` (`selected`)
- **WHEN** a widget is both `peek` and `selected`
- **THEN** it shows the `selected` border

## ADDED Requirements

### Requirement: Peek

`WidgetShell` SHALL accept `peek?: boolean`. While `peek` is true, the shell SHALL show a 2 px `border-strong` border drawn inside (the 1 px border plus a 1 px inset `box-shadow`), with no change of size, body or header. `peek` SHALL combine with every state and keep the dashed style in `low_confidence` (WAITING: drawn for `ready` only). `selected` SHALL win over it, and it SHALL win over hover.

`peek` SHALL add no ARIA and SHALL NOT move focus. It SHALL change over `--motion-duration-fast` with `--motion-ease-standard`. Nothing moves, so the transition is the same under `prefers-reduced-motion: reduce`.

`peek` is separate from the highlight wash (`highlight`), and both can show at once.

The canvas SHALL set `peek` on the widget whose chat summary row has the pointer or keyboard focus, and only while it has it (see "The conversation" of `chat-panel`). The stylesheet SHALL use token variables only.

#### Scenario: Peek

- **WHEN** `peek` is true in state `ready`
- **THEN** the computed border is 2 px of `--color-border-strong` and the widget's box is the same size as without it

#### Scenario: Peek is not selection

- **WHEN** `peek` is true and `selected` is false
- **THEN** Edit is not pressed, there is no resize handle and the border is not `text-default`

#### Scenario: Reduced motion

- **WHEN** the stylesheet is read for `prefers-reduced-motion: reduce`
- **THEN** the peek border still changes over `--motion-duration-fast`, and no rule for it uses `transform`
