## MODIFIED Requirements

### Requirement: The IdeaCard component

`@paneloom/design-system` SHALL export `IdeaCard` (Figma 747:27090) with the props `text` (the request), `type` (`KpiCard`, `LineChart`, `BarChart` or `DataTable`) and `onSelect`. It SHALL be one `button` (`type="button"`) whose accessible name is its text. It SHALL hold a glyph tile 28 × 28, `surface-sunken`, `radius-control`, with a 16 px icon of its type: `hash` for `KpiCard`, `chart-line` for `LineChart`, `chart-bar` for `BarChart` and `table-2` for `DataTable` (`HashIcon` and `ChartBarIcon` are `action` icons in `icons.tsx` and `ICON_CATALOGUE`, with their own gestures; the others the existing exports), then the text in `body` and `text-default`, on one line, cut with an ellipsis when it does not fit (the whole text is the button's `title`). The glyph is decoration (`aria-hidden`). Its frame SHALL be `surface-default`, a 1 px `border-default` and `radius-control`; on hover `border-strong`, changing over `--motion-duration-hover`; on keyboard focus `focus-ring-canvas`; it has no tilt, no rim and no press scale. Its padding SHALL be `space-3` (12 px) vertically and `space-4` (16 px) horizontally, and the gap between the tile and the text `space-3` (12 px). It SHALL have stories in light and dark: one card of each type, a long text, and the 2 × 2 group.

#### Scenario: Name and role

- **WHEN** `IdeaCard` `text="Total revenue"` `type="KpiCard"` is rendered
- **THEN** it is a `button` named "Total revenue" with the `hash` icon in a 28 × 28 tile, the icon is `aria-hidden`, and the axe check passes

#### Scenario: A long text

- **WHEN** the text is longer than the card
- **THEN** it stays on one line, ends with an ellipsis, and the card is the same height as one with a short text

#### Scenario: The bar glyph

- **WHEN** `IdeaCard` `type="BarChart"` is rendered
- **THEN** its tile shows the `chart-bar` icon

#### Scenario: Keyboard

- **WHEN** the card has focus and Enter or Space is pressed
- **THEN** `onSelect` is called once and the card shows `focus-ring-canvas` while focused

## ADDED Requirements

### Requirement: The start cards play their icon gesture

The glyph of an `IdeaCard` and the icon of a `SourceChoiceCard` SHALL play their gesture once when the card is hovered or takes keyboard focus, by the rules of every icon gesture: never when the cards appear, never on touch, none under reduced motion.

#### Scenario: Hover plays the glyph

- **WHEN** an `IdeaCard` of type `BarChart` is hovered on a device with hover
- **THEN** the bars of its `chart-bar` glyph draw out one after another, once

#### Scenario: Keyboard focus plays the icon

- **WHEN** a `SourceChoiceCard` with a `DatabaseIcon` takes keyboard focus
- **THEN** the icon plays its `database` gesture once

#### Scenario: Appearing does not play it

- **WHEN** the idea cards appear (`playIdeaIn`) or the page loads, with no pointer on them
- **THEN** no glyph moves

#### Scenario: Touch and reduced motion

- **WHEN** the device has no hover, or the person prefers reduced motion, and a card is tapped or focused
- **THEN** no glyph or icon moves

#### Scenario: Each idea type has a gesture

- **WHEN** each of the four idea cards is hovered
- **THEN** `KpiCard` draws `hash`, `LineChart` draws `chart-line`, `BarChart` draws `chart-bar` and `DataTable` redraws `table-2`
