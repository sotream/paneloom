## MODIFIED Requirements

### Requirement: Dashboards page

The Dashboards page SHALL show a page header (top level, title "Dashboards", no page action) and, `space-6` under it, a grid of dashboard cards (the grid of "Page frame and grid"). A card SHALL be its layout thumbnail with no frame around it, and under it, `space-3` below, a name row 28 px high with the title in `title` (one line, an ellipsis when it is long) and, at the right, the ⋯ menu button, then one meta line in `label` and `text-subtle`: the source's name, the widget count and the update time ("Shop orders · 4 widgets · Updated 1 h ago"); a dashboard with no widget says "No widgets yet" in place of the count. The card SHALL link to the dashboard (the title is the link, stretched over the thumbnail and the text). The thumbnail SHALL be the `LayoutThumbnail` of "Layout thumbnail": 16:10, the layout drawn as a schematic, no title, query or data, hidden from assistive technology. On hover and on keyboard focus the card SHALL behave as "One hover language for cards" says, and with a mouse its thumbnail SHALL tilt as "Dashboard card tilt" says; the card SHALL NOT lift. The card's ⋯ menu button SHALL show on hover and on focus within the card (always where there is no hover) and SHALL be a sibling of the link, not inside it. The list endpoint SHALL return each dashboard's `layout` and `widgetCount`. Rename and Delete dashboard in a card's ⋯ menu SHALL be present only for the roles that may use them (`editor`, `admin`) and, when the row carries `level`, only when it is `edit` or `manage`; a row with no `level` (an older server) follows the role alone. Duplicate follows the role alone: a person who has `use` on the source and the editor role may duplicate a dashboard they only `view`, which creates their own new dashboard from data they can already see. A page with no dashboards SHALL show the `EmptyState` of "Empty pages": for an editor and an admin "Build your first dashboard" with a primary New dashboard button, or, with no source, "Add your data" with a button to Sources.

#### Scenario: A card

- **WHEN** a dashboard has a KPI at the top and a wide chart below
- **THEN** its thumbnail shows a KPI cell above a wide line-chart cell in the same proportions as the grid, and the card has no border of its own

#### Scenario: The meta line

- **WHEN** a dashboard "Sales pipeline" on the source "Sales CRM" has 4 widgets and was updated an hour ago
- **THEN** the card shows "Sales pipeline" and the one line "Sales CRM · 4 widgets · Updated 1 h ago"

#### Scenario: Hover and focus

- **WHEN** the pointer is over a card, and when a card's link has keyboard focus
- **THEN** the thumbnail has `border-strong` and `shadow-popover` on hover, and `focus-ring-canvas` on focus, and the ⋯ button is visible in both; the card does not move up

#### Scenario: Menu on a card

- **WHEN** keyboard focus reaches a card's ⋯ button
- **THEN** the button is visible, and it is not a descendant of the card's link

#### Scenario: An empty dashboard

- **WHEN** a dashboard has no widget
- **THEN** its thumbnail is the dashed `empty` variant with "No widgets yet" and its meta line reads "<source> · No widgets yet · Updated <time>"

#### Scenario: No sources

- **WHEN** there are no sources and the person is an editor
- **THEN** the page shows "Add your data" and a button "Add your data" that goes to `#/sources`, and no card

#### Scenario: No dashboards

- **WHEN** there are no dashboards and a source exists and the person is an editor
- **THEN** the page shows "Build your first dashboard" with the New dashboard button

#### Scenario: Empty for a viewer

- **WHEN** there are no dashboards and the person is a `viewer`
- **THEN** the page says there are none and offers no button

#### Scenario: A card of a view-only row

- **GIVEN** an editor and a row whose `level` is `view`
- **WHEN** the editor opens that card's menu
- **THEN** it holds Duplicate and Copy link and no Rename, divider or Delete dashboard

## ADDED Requirements

### Requirement: One hover language for cards

`DashboardCard` and `SourceCard` SHALL share one hover language. The framed part of the card (the thumbnail of a `DashboardCard`, the whole card of a `SourceCard`) SHALL take the `border-strong` border and `shadow-popover` while the pointer is over the card (the name row and meta line of a `DashboardCard` included), changing over `--motion-duration-hover` with `--motion-ease-standard`; the ⋯ menu button SHALL show on hover and on focus within the card (always where there is no hover); and on keyboard focus (`:focus-visible` on the card's link) the framed part SHALL show `focus-ring-canvas`. Only the thumbnail of a `DashboardCard` SHALL tilt; a `SourceCard` SHALL NOT tilt.

#### Scenario: A source card hovers like a dashboard card

- **WHEN** the pointer is over a source card, and over a dashboard card
- **THEN** the source card has `border-strong` and `shadow-popover`, the dashboard card's thumbnail has the same two, and the ⋯ button is visible on both

#### Scenario: A source card does not tilt

- **WHEN** a mouse moves over a source card
- **THEN** the card has no `transform` and no `--pl-tilt-x`, `--pl-tilt-y` or `--pl-rim-angle`

#### Scenario: Keyboard focus

- **WHEN** the link of a dashboard card, and the link of a source card, take focus with the keyboard
- **THEN** the dashboard card's thumbnail and the source card show `focus-ring-canvas`

### Requirement: Dashboard card tilt

With a mouse (a `pointerType` of `mouse`, on a device with `hover: hover`) and without a reduced-motion preference, the thumbnail of a `DashboardCard` SHALL lean toward the pointer by up to 7 degrees at its edge (`rotateX` from the vertical and `rotateY` from the horizontal position of the pointer against the thumbnail, held at the thumbnail's edge when the pointer is on the name row or the meta line) and SHALL grow by 2 % while it leans; the text under the thumbnail SHALL stay still. A metallic rim, a 1.5 px ring that runs round the thumbnail's edge, SHALL fade in on hover and out on leave and SHALL follow the pointer's angle; there SHALL be no glare on the thumbnail's surface, so nothing shines over the data. The rim SHALL be drawn from existing colour tokens only (`text-default` and `surface-default`, mixed; the light end in the dark theme is `text-default`). The tilt SHALL move over `--motion-duration-fast` while the pointer moves and return over `--motion-duration-slow`, the rim SHALL fade over `--motion-duration-base`, all with `--motion-ease-standard`. On touch, and with a reduced-motion preference, the thumbnail SHALL NOT tilt, scale or show the rim and the hover SHALL be the border and shadow of "One hover language for cards" only.

#### Scenario: Leaning toward the pointer

- **WHEN** a mouse is at the top right corner of a card's thumbnail
- **THEN** the lean reaches 7 degrees on both axes, and with the pointer at the centre of the thumbnail the thumbnail does not lean

#### Scenario: The pointer leaves

- **WHEN** the pointer leaves the card
- **THEN** the thumbnail returns to flat and the rim fades out

#### Scenario: The text stays

- **WHEN** the thumbnail leans
- **THEN** the name row and the meta line have no transform

#### Scenario: Touch and reduced motion

- **WHEN** the person uses a touch screen, or has a reduced-motion preference
- **THEN** the thumbnail has no transform and no rim, and the hover shows `border-strong` and `shadow-popover`
