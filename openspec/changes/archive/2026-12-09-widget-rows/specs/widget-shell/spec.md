## ADDED Requirements

### Requirement: The move grip, the drag chip and the resize handle

This extends "Header" and "Selection". With `canMove` (the canvas sets it for a person who can edit, on a canvas of 600 px or more, outside `assembling`), `WidgetShell` SHALL render a move grip: a button with the icon `GripVerticalIcon` (lucide `grip-vertical`, a new export of `icons.tsx` with its entry in the icon catalogue), 16 px, `icon-muted`, in the left padding of the header beside the title, not moving the title; its accessible name is `moveLabel` ("Move <title>" from the canvas). The grip SHALL be visible while the header is hovered on a pointer device (`hover: hover`), while it has the keyboard focus, and while the widget is dragged, and invisible otherwise, still in the tab order. The header outside its buttons SHALL be the drag handle (`onMoveStart` with the pointer event); the shell SHALL NOT start a drag from Show query, Edit, the bell or the grip's own click. With `canResize`, the 8 px square of "Selection" at the bottom right SHALL also show on hover (pointer devices only), SHALL be the resize handle (`onResizeStart`), and SHALL have a hit area of at least 16 × 16 px; it is not focusable (the keyboard resizes with the separators of the canvas). Without `canMove` and `canResize` the shell SHALL look and behave as before.

`WidgetDragChip` SHALL be a new design-system component that the pointer carries while a widget is moved: one line with the icon of the widget's type (the type icons of a change row, `icon-catalogue`: `HashIcon` for `KpiCard`, `ChartLineIcon` for `LineChart`, `ChartBarIcon` for `BarChart`, `Table2Icon` for `DataTable`; 16 px, `icon-muted`) and the widget's title (style `title`, `text-default`, one line cut with "…" at 240 px), on `surface-popover` with a 1 px `border-strong`, `radius-control`, `shadow-popover` and `space-2` / `space-3` padding, as the designer's Figma frame `WidgetDragChip` (899:5359), hidden from assistive technology (the canvas announces the move). It SHALL have stories in light and dark.

#### Scenario: Hover shows the grip

- **WHEN** an editor hovers the header of a `ready` shell with `canMove`
- **THEN** the grip is visible left of the title, the title does not move, and the corner square is shown

#### Scenario: Keyboard focus

- **WHEN** the grip gets the keyboard focus
- **THEN** it is visible with the focus ring and its name is "Move Revenue"

#### Scenario: Not for everyone

- **WHEN** a shell has neither `canMove` nor `canResize`
- **THEN** there is no grip, no hover square, and a drag on the header calls nothing

#### Scenario: The chip

- **WHEN** a `WidgetDragChip` has the title "Monthly recurring revenue by plan and region over the last year"
- **THEN** it is one line in the style `title`, cut with "…" at 240 px, on `surface-popover` with a `border-strong` border, and has no accessible text
- **WHEN** the moved widget is a bar chart, and then a table
- **THEN** the chip shows `ChartBarIcon`, and then `Table2Icon`, and never `GripVerticalIcon`
