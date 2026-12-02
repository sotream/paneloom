## MODIFIED Requirements

### Requirement: Empty pages

An empty Dashboards or Sources page SHALL show an `EmptyState` as its first row, with no toolbar row and no action anywhere else on the page ("List page layout"). It SHALL have, centred and at most 440 px wide:

- the illustration of `illustrations` "Where each illustration goes" (440 × 240, smaller in a narrower container), shown while `showIllustration` is true (the default);
- 24 px (`space-6`) below the illustration, the heading in `heading` (16/24, weight 500; pending the token export);
- 4 px under the heading, the body in `body` and `text-muted`, one or two lines;
- 16 px below those, the action buttons, centred.

There is no 48 px icon tile and no other mark. The state SHALL be centred in the page content, `space-8` under the top bar (or the tab bar).

For Dashboards it SHALL read "Build your first dashboard" and "Describe what you want to see. Paneloom picks the widgets and shows the query behind every number." with a primary "New dashboard" button for an editor and an admin, and the illustration `paneloom-01`. With no source, both with `paneloom-02`:

- an admin SHALL read "Add your data", with the Sources text of "The empty Sources page" ("Connect a database or upload a CSV file. Paneloom only reads it: nothing is changed in your database.") and a primary "Add your data" button to `#/sources`;
- an editor who is not an admin SHALL see "No data yet" and "Ask an admin to connect a database or upload a CSV file. Then you can create dashboards here." with no button, because only an admin can add a source.

A person who cannot act SHALL see the illustration, the heading and a line and no button. On Dashboards a viewer sees `paneloom-03`, "No dashboards yet" and "Dashboards your team creates will appear here.". On Sources a person who is not an admin sees `paneloom-02`, "No sources yet" and only the first sentence, "Ask an admin to connect a database or upload a CSV file." ("The empty Sources page").

The design-system `EmptyState` SHALL have one shape: an optional `illustration` (an `Illustration` `name`), `showIllustration` (boolean, default true; false hides the illustration, kept for a later empty state inside a panel or a widget: no screen sets it to false, and in a narrow container the illustration scales down instead), `heading`, the body, and optional `actions`; and the `page=alerts` variant of `alert-components` "EmptyState for alerts". The props `icon` and `mark` SHALL be removed. Each drawn variant SHALL be a story in light and dark: `Dashboards first`, `Dashboards no data`, `Dashboards viewer`, `Sources`, `Sources no access`, `Alerts`, `Reports`.

#### Scenario: Dashboards

- **WHEN** an editor opens Dashboards with a source and no dashboard
- **THEN** the page shows `paneloom-01`, "Build your first dashboard" 24 px under it, the line and a primary "New dashboard" button, and no tile

#### Scenario: No button without the role

- **WHEN** a viewer opens an empty Dashboards page
- **THEN** `paneloom-03`, the heading "No dashboards yet", the line "Dashboards your team creates will appear here." and no button show

#### Scenario: An admin with no source

- **WHEN** an admin opens an empty Dashboards page and there is no source
- **THEN** `paneloom-02`, the heading "Add your data", the line "Connect a database or upload a CSV file. Paneloom only reads it: nothing is changed in your database." and a primary "Add your data" button to `#/sources` show

#### Scenario: An editor with no source

- **WHEN** an editor who is not an admin opens an empty Dashboards page and there is no source
- **THEN** `paneloom-02`, the heading "No data yet", the line "Ask an admin to connect a database or upload a CSV file. Then you can create dashboards here." and no button show, and no tile

#### Scenario: Left-aligned

- **WHEN** the empty page is shown in a 1440 px window
- **THEN** the state is no longer left-aligned: it is centred in the page content, at most 440 px wide, its illustration, heading, body and buttons each centred

#### Scenario: Without the illustration

- **WHEN** an `EmptyState` is rendered with `showIllustration={false}`
- **THEN** it shows the heading, the body and the actions, centred, and no illustration and no space for one
