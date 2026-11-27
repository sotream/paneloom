## MODIFIED Requirements

### Requirement: Empty pages

An empty Dashboards or Sources page SHALL show an `EmptyState` under the page header. It SHALL have:

- a 48 px tile (`surface-sunken`, `radius-widget`) holding a 24 px `icon-muted` icon: `layout-grid` for Dashboards, and `database` for the Dashboards page of an editor with no source. The admin's first-run Sources page has no tile: the animated P takes the icon's place, see "The empty Sources page";
- 16 px below the tile, the heading in `heading` (16/24, weight 500; pending the token export);
- 4 px under the heading, one line in `body` and `text-muted`;
- 16 px below those, the action buttons.

The state SHALL be at most 440 px wide, at the left of the page, `space-8` under the header.

For Dashboards it SHALL read "Build your first dashboard" and "Describe what you want to see. Paneloom picks the widgets and shows the query behind every number." with a primary "New dashboard" button for an editor and an admin. With no source:

- an admin SHALL read "Add your data", with the Sources text of "The empty Sources page" ("Connect a database or upload a CSV file. Paneloom only reads it: nothing is changed in your database.") and a primary "Add your data" button to `#/sources`;
- an editor who is not an admin SHALL see the `database` tile, "No data yet" and "Ask an admin to connect a database or upload a CSV file. Then you can create dashboards here." with no button, because only an admin can add a source.

A person who cannot act SHALL see the heading and a line and no button. On Dashboards a viewer sees the `layout-grid` tile, "No dashboards yet" and "Dashboards your team creates will appear here.". On Sources a person who is not an admin sees the `database` tile, "No sources yet" and only the first sentence, "Ask an admin to connect a database or upload a CSV file." ("The empty Sources page").

The design-system `EmptyState` SHALL keep one shape (an optional `icon` or an optional `mark`, `heading`, the line, optional `actions`), with no `page` prop. `mark` is a node drawn in the icon's place with no 48 px tile, with the same 16 px gap to the heading; `icon` and `mark` are never given together. Each drawn variant SHALL be a story in light and dark: `Dashboards no data`, `Dashboards viewer`, `Sources no access`.

#### Scenario: Dashboards

- **WHEN** an editor opens Dashboards with a source and no dashboard
- **THEN** the page shows the `layout-grid` tile, "Build your first dashboard", the line and a primary "New dashboard" button

#### Scenario: No button without the role

- **WHEN** a viewer opens an empty Dashboards page
- **THEN** the `layout-grid` tile, the heading "No dashboards yet", the line "Dashboards your team creates will appear here." and no button show

#### Scenario: An admin with no source

- **WHEN** an admin opens an empty Dashboards page and there is no source
- **THEN** the heading "Add your data", the line "Connect a database or upload a CSV file. Paneloom only reads it: nothing is changed in your database." and a primary "Add your data" button to `#/sources` show

#### Scenario: An editor with no source

- **WHEN** an editor who is not an admin opens an empty Dashboards page and there is no source
- **THEN** the `database` tile, the heading "No data yet", the line "Ask an admin to connect a database or upload a CSV file. Then you can create dashboards here." and no button show

#### Scenario: Left-aligned

- **WHEN** the empty page is shown in a 1440 px window
- **THEN** the state starts at the page's left edge and is at most 440 px wide

### Requirement: One hover language for cards

`DashboardCard` and `SourceCard` SHALL share one hover language. The framed part of the card (the thumbnail of a `DashboardCard`, the whole card of a `SourceCard`) SHALL take the `border-strong` border and `shadow-popover` while the pointer is over the card (the name row and meta line of a `DashboardCard` included), changing over `--motion-duration-hover` with `--motion-ease-standard`; the ⋯ menu button SHALL show on hover and on focus within the card (always where there is no hover); and on keyboard focus (`:focus-visible` on the card's link) the framed part SHALL show `focus-ring-canvas`. Both frames SHALL also show the metallic rim of "Dashboard card tilt" (on the thumbnail of a `DashboardCard`, on the whole card of a `SourceCard`). Only the thumbnail of a `DashboardCard` SHALL tilt; a `SourceCard` SHALL NOT tilt or scale.

#### Scenario: A source card hovers like a dashboard card

- **WHEN** the pointer is over a source card, and over a dashboard card
- **THEN** the source card has `border-strong`, `shadow-popover` and the metallic rim, the dashboard card's thumbnail has the same three, and the ⋯ button is visible on both

#### Scenario: A source card does not tilt

- **WHEN** a mouse moves over a source card
- **THEN** the card has no `transform` and no `--pl-tilt-x` or `--pl-tilt-y`; it may carry `--pl-rim-angle`, which only turns the rim

#### Scenario: Keyboard focus

- **WHEN** the link of a dashboard card, and the link of a source card, take focus with the keyboard
- **THEN** the dashboard card's thumbnail and the source card show `focus-ring-canvas`

### Requirement: Dashboard card tilt

With a mouse (a `pointerType` of `mouse`, on a device with `hover: hover`) and without a reduced-motion preference, the thumbnail of a `DashboardCard` SHALL lean toward the pointer by up to 7 degrees at its edge (`rotateX` from the vertical and `rotateY` from the horizontal position of the pointer against the thumbnail, held at the thumbnail's edge when the pointer is on the name row or the meta line) and SHALL grow by 2 % while it leans; the text under the thumbnail SHALL stay still. A metallic rim, a 1.5 px ring that runs round the thumbnail's edge, SHALL fade in on hover and out on leave and SHALL follow the pointer's angle. A `SourceCard` SHALL draw the same rim round the whole card (its edge, the same 1.5 px, colours, angle and fades), with no tilt and no scale, so the card and its text stay still; there SHALL be no glare on the thumbnail's surface, so nothing shines over the data. The rim SHALL be drawn from existing colour tokens only (`text-default` and `surface-default`, mixed; the light end in the dark theme is `text-default`). The tilt SHALL move over `--motion-duration-fast` while the pointer moves and return over `--motion-duration-slow`, the rim SHALL fade over `--motion-duration-base`, all with `--motion-ease-standard`. On touch, and with a reduced-motion preference, the thumbnail (and a `SourceCard`) SHALL NOT tilt, scale or show the rim and the hover SHALL be the border and shadow of "One hover language for cards" only.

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

#### Scenario: A source card has the rim

- **WHEN** a mouse moves over a source card
- **THEN** a 1.5 px metallic rim fades in round the whole card and its angle follows the pointer, and the card has no `transform`; on leave the rim fades out

#### Scenario: A source card on touch and reduced motion

- **WHEN** the person uses a touch screen, or has a reduced-motion preference, and hovers or taps a source card
- **THEN** the card shows `border-strong` and `shadow-popover` only, with no rim
