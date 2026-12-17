## ADDED Requirements

### Requirement: Gestures of hash and chart-bar

`hash` SHALL draw its four strokes one after another, the two upright strokes first and then the two crossbars; `chart-bar` SHALL draw its three bars out from the axis one after another, top bar first.

#### Scenario: Hash is written

- **WHEN** a control holds `HashIcon` and is hovered
- **THEN** the upright strokes start first, then the crossbars, each `var(--motion-stagger)` after the one before, and the first frame draws nothing

#### Scenario: Bars draw from the axis

- **WHEN** a control holds `ChartBarIcon` and is hovered
- **THEN** the top bar (`M7 6h3`) starts first, then the middle (`M7 11h12`), then the bottom (`M7 16h8`), each growing from the axis; the axis does not move

#### Scenario: Same rules as the other gestures

- **WHEN** the control is disabled or `aria-disabled`, has `data-quiet`, or the person prefers reduced motion
- **THEN** neither icon moves

### Requirement: Cards are controls for icon gestures

The hover and focus rules of icon gestures SHALL cover `IdeaCard` and `SourceChoiceCard` as they cover `IconButton`, `Button` and `MenuItem`, with the same exclusions.

#### Scenario: A card icon plays

- **WHEN** an `IdeaCard` is hovered
- **THEN** its glyph plays its gesture once, and a disabled or `data-quiet` card plays none
