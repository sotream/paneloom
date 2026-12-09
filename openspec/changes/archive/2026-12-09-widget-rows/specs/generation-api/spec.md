## MODIFIED Requirements

### Requirement: A version saved from a model answer has no empty row

Whenever a version is saved from a model answer, the server SHALL compute its layout by the row rules before it stores it, once, after the answer is validated: `modelLayout` for the first dashboard of `POST /api/v1/generate` and for a chat turn with outcome `changes` (`POST /api/v1/dashboards/:id/chat`) on a dashboard that has no widget other than a `Filter`; `mergeLayout` with the stored layout for any other chat turn with outcome `changes` and for a model edit of one widget (`POST /api/v1/dashboards/:id/widgets/:widgetId/edit`) (`layout-rules` "A layout from the model" and "A widget added or changed later"). Both write the layout with `toLayout`, so the stored version has no empty row, the rows the answer did not touch included, and the order of the widgets is kept. This replaces the pass `closeEmptyRows` on model answers. The `dashboard` in the response SHALL be the document that is stored. A save that is not from a model answer (`POST /api/v1/dashboards`, `PUT /api/v1/dashboards/:id`, `PUT /api/v1/dashboards/:id/layout`, revert) SHALL store the layout it is given and the rule SHALL NOT run on it. Stored versions SHALL NOT be rewritten by this rule and a read SHALL NOT change a layout.

#### Scenario: A generation with a gap

- **WHEN** the model's dashboard has widgets at rows 0 and 3 and nothing in rows 1 and 2
- **THEN** the stored version 1 has the second row right after the first and the response `dashboard` equals it

#### Scenario: A chat change with a gap

- **WHEN** a chat turn with outcome `changes` returns a document whose rows 4 and 5 are empty
- **THEN** the new version has no empty row, with the order of the widgets unchanged

#### Scenario: A point edit closes a gap elsewhere

- **GIVEN** a stored dashboard with an empty row 2 and a widget at row 5
- **WHEN** a model edit of another widget is saved
- **THEN** the new version has no empty row, and the widget that was at row 5 keeps its place in the order

#### Scenario: A document with no empty row

- **WHEN** a chat answer changes only the title of a widget of a dashboard stored in rows
- **THEN** the stored layouts equal the stored layouts of the version before

#### Scenario: A turn that stores nothing

- **WHEN** a chat turn answers with a question, a text or a removal proposal
- **THEN** no version is stored and no layout is changed

#### Scenario: A manual save is stored as sent

- **WHEN** `PUT /api/v1/dashboards/:id` receives a valid document with an empty row
- **THEN** the version is stored with that layout

#### Scenario: An old dashboard is not rewritten

- **GIVEN** a stored dashboard whose version has an empty row
- **WHEN** it is read
- **THEN** the stored `row` values are returned as stored, and the layout is written in rows by the next version saved from a model answer or by the first layout save
