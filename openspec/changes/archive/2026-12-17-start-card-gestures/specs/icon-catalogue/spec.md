## ADDED Requirements

### Requirement: HashIcon and ChartBarIcon are action icons

`HashIcon` (Lucide `hash`) and `ChartBarIcon` (Lucide `chart-bar`) SHALL be `action` icons in `icons.tsx` and `ICON_CATALOGUE`, with the classes `pl-gesture--hash` and `pl-gesture--chart-bar`.

#### Scenario: The catalogue

- **WHEN** the catalogue test runs
- **THEN** both icons are `action`, render their gesture class, and `icon-motion.css` has a hover rule and a reduced-motion rule for each; neither is `status`

#### Scenario: Geometry unchanged

- **WHEN** either icon is rendered at 16 px
- **THEN** its shapes are those of the Lucide icon, at `pl-icon` with `aria-hidden="true"`

#### Scenario: Chat rows stay still

- **WHEN** a change row of the chat summary shows its type icon (`hash`, `chart-bar` and the rest) and the row is hovered
- **THEN** the icon does not move, because a row is not a control that starts anything
