## MODIFIED Requirements

### Requirement: Dashboards page

The Dashboards page SHALL list dashboards as cards. A card SHALL show a layout thumbnail, the title, the source name, the widget count and the update time, and SHALL link to the dashboard. The thumbnail SHALL show each widget as a rectangle at its position and size on the 12-column grid with an icon of its type, in neutral grey (the whole thumbnail `surface-sunken` with a 1 px `border-default` outline, the rectangles filled `border-strong`), SHALL carry no title, query or data and SHALL be hidden from assistive technology. On hover the card SHALL take the `border-strong` border and `shadow-popover` and lift 2 px (no lift with reduced motion). The card's ⋯ menu button SHALL show on hover and on focus within the card and SHALL be a sibling of the link, not inside it. The list endpoint SHALL return each dashboard's `layout` and `widgetCount`. Rename and Delete dashboard in a card's ⋯ menu SHALL be present only for the roles that may use them (`editor`, `admin`) and, when the row carries `level`, only when it is `edit` or `manage`; a row with no `level` (an older server) follows the role alone. Duplicate follows the role alone: a person who has `use` on the source and the editor role may duplicate a dashboard they only `view`, which creates their own new dashboard from data they can already see. A page with no dashboards SHALL say so and, for an editor, offer New dashboard; with no sources it SHALL say "Connect data first" and link to Sources.

#### Scenario: A card

- **WHEN** a dashboard has a KPI at the top and a wide chart below
- **THEN** its thumbnail shows a small rectangle above a wide one in the same proportions as the grid

#### Scenario: No sources

- **WHEN** there are no sources
- **THEN** the empty state says "Connect data first" and its link goes to `#/sources`

#### Scenario: Menu on a card

- **WHEN** keyboard focus reaches a card's ⋯ button
- **THEN** the button is visible, and it is not a descendant of the card's link

#### Scenario: Empty

- **WHEN** there are no dashboards and the person is a `viewer`
- **THEN** the page says there are none and offers no button

#### Scenario: A card of a view-only row

- **GIVEN** an editor and a row whose `level` is `view`
- **WHEN** the editor opens that card's menu
- **THEN** it holds Duplicate and Copy link and no Rename, divider or Delete dashboard
