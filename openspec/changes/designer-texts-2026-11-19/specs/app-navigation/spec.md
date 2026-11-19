## MODIFIED Requirements

### Requirement: Empty pages

An empty Dashboards or Sources page SHALL show an `EmptyState` under the page header. It SHALL have:

- a 48 px tile (`surface-sunken`, `radius-widget`) holding a 24 px `icon-muted` icon: `layout-grid` for Dashboards, and `database` for the Dashboards page of an editor with no source. The admin's first-run Sources page has no tile, see "The empty Sources page";
- 16 px below the tile, the heading in `heading` (16/24, weight 500; pending the token export);
- 4 px under the heading, one line in `body` and `text-muted`;
- 16 px below those, the action buttons.

The state SHALL be at most 440 px wide, at the left of the page, `space-8` under the header.

For Dashboards it SHALL read "Build your first dashboard" and "Describe what you want to see. Paneloom picks the widgets and shows the query behind every number." with a primary "New dashboard" button for an editor and an admin. With no source:

- an admin SHALL read "Add your data", with the Sources text of "The empty Sources page" ("Upload a CSV or connect a database. Paneloom only reads it: nothing is changed in your database.") and a primary "Add your data" button to `#/sources`;
- an editor who is not an admin SHALL see the `database` tile, "No data yet" and "Ask an admin to connect a database or upload a CSV file. Then you can create dashboards here." with no button, because only an admin can add a source.

A person who cannot act SHALL see the heading and a line and no button. On Dashboards a viewer sees the `layout-grid` tile, "No dashboards yet" and "Dashboards your team creates will appear here.". On Sources a person who is not an admin sees the `database` tile, "No sources yet" and only the first sentence, "Ask an admin to connect a database or upload a CSV file." ("The empty Sources page").

The design-system `EmptyState` SHALL keep one shape (an optional `icon`, `heading`, the line, optional `actions`), with no `page` prop. Each drawn variant SHALL be a story in light and dark: `Dashboards no data`, `Dashboards viewer`, `Sources no access`.

#### Scenario: Dashboards

- **WHEN** an editor opens Dashboards with a source and no dashboard
- **THEN** the page shows the `layout-grid` tile, "Build your first dashboard", the line and a primary "New dashboard" button

#### Scenario: No button without the role

- **WHEN** a viewer opens an empty Dashboards page
- **THEN** the `layout-grid` tile, the heading "No dashboards yet", the line "Dashboards your team creates will appear here." and no button show

#### Scenario: An admin with no source

- **WHEN** an admin opens an empty Dashboards page and there is no source
- **THEN** the heading "Add your data", the line "Upload a CSV or connect a database. Paneloom only reads it: nothing is changed in your database." and a primary "Add your data" button to `#/sources` show

#### Scenario: An editor with no source

- **WHEN** an editor who is not an admin opens an empty Dashboards page and there is no source
- **THEN** the `database` tile, the heading "No data yet", the line "Ask an admin to connect a database or upload a CSV file. Then you can create dashboards here." and no button show

#### Scenario: Left-aligned

- **WHEN** the empty page is shown in a 1440 px window
- **THEN** the state starts at the page's left edge and is at most 440 px wide

