## ADDED Requirements

### Requirement: A LineChart with several measures needs four rows

A `LineChart` whose query has more than one measure SHALL have `layout.h` of at least 4, because a widget of at most three rows is drawn at the small size, which shows one series. A violation SHALL be reported as `layout_too_small` at `<widget>/layout` with `expected` `{ "minW": <n>, "minH": 4 }` and `received` `{ "w": <n>, "h": <n> }`, `minW` being the catalog's minimum width, and the message SHALL say that a LineChart with several measures needs at least 4 rows. A LineChart with one measure SHALL not be affected.

#### Scenario: Three measures in 4x3

- **GIVEN** a LineChart with three measures and `layout` `{ w: 4, h: 3 }`
- **WHEN** the widget is validated
- **THEN** `errors` has `{ code: "layout_too_small", path: "<widget>/layout", expected: { minW: 4, minH: 4 }, received: { w: 4, h: 3 } }`

#### Scenario: Three measures in 6x4

- **GIVEN** the same chart with `layout` `{ w: 6, h: 4 }`
- **WHEN** the widget is validated
- **THEN** there is no layout issue

#### Scenario: One measure in 4x3

- **GIVEN** a LineChart with one measure and `layout` `{ w: 4, h: 3 }`
- **WHEN** the widget is validated
- **THEN** there is no layout issue
