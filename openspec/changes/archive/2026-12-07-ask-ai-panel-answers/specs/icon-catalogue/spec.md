## ADDED Requirements

### Requirement: FunnelIcon

`icons.tsx` SHALL export `FunnelIcon`, drawn from Lucide `funnel`, a `status` icon (it marks a kind, stays still and has no `pl-gesture--*` class), with an `ICON_CATALOGUE` entry.

#### Scenario: The funnel

- **WHEN** `FunnelIcon` is rendered with no props
- **THEN** it is a 16 px `svg` with `pl-icon` and `aria-hidden="true"` and no `pl-gesture--*` class, and the catalogue test passes with `{ lucide: "funnel", kind: "status" }`

### Requirement: The type icons of a change row

A change row SHALL draw its type icon from `HashIcon`, `ChartLineIcon`, `ChartBarIcon`, `Table2Icon`, `FunnelIcon` and `LayoutGridIcon`, at 16 px in `icon-muted`. They stay still when the row is hovered.

#### Scenario: A hovered row

- **WHEN** a change row with a type icon is hovered
- **THEN** the icon does not move
