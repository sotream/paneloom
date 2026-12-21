## ADDED Requirements

### Requirement: LightbulbIcon is an action icon (1 of 2)

`LightbulbIcon` (Lucide `lightbulb`, ISC, Lucide 1.72.0) SHALL be an `action` icon in `icons.tsx` and `ICON_CATALOGUE`, with the class `pl-gesture--lightbulb`, 16 px, `aria-hidden="true"`.

Its geometry SHALL be the Lucide icon's (the glass `M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5` and the two base strokes `M9 18h6` and `M10 22h4`).

#### Scenario: The catalogue

- **WHEN** the catalogue test runs
- **THEN** `LightbulbIcon` is `action` with the gesture `lightbulb`, renders `pl-gesture--lightbulb`, and `icon-motion.css` has a hover rule and a reduced-motion rule for it

### Requirement: LightbulbIcon is an action icon (2 of 2)

It SHALL appear on the Storybook page `Foundations / Icons` (it is in Figma, Foundations, Icons).

`layout-grid` keeps its meaning "widgets" in the chat summary rows and SHALL NOT be replaced.

#### Scenario: Geometry unchanged

- **WHEN** it is rendered at 16 px
- **THEN** its shapes are those of the Lucide icon, at `pl-icon`

#### Scenario: Chat rows keep layout-grid

- **WHEN** a chat row says "6 widgets"
- **THEN** its icon is `layout-grid`
