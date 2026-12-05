## ADDED Requirements

### Requirement: A version saved from a model answer has no empty row

Whenever a version is saved from a model answer, the server SHALL close every empty row of the document before it stores it: a row index that no widget covers (`row` to `row + h - 1`) SHALL be dropped, and every widget below it SHALL move up by the number of such rows above its own `row`, keeping its `col`, `w`, `h` and the order of the widgets. This applies to the first dashboard of `POST /api/v1/generate`, to a chat turn with outcome `changes` (`POST /api/v1/dashboards/:id/chat`) and to a model edit of one widget (`POST /api/v1/dashboards/:id/widgets/:widgetId/edit`). It SHALL close the whole document, including gaps in widgets the answer did not touch, and a space beside a remaining widget SHALL stay as it is. The rule SHALL be the pure function `closeEmptyRows` of the widgets, run once after the answer is validated. The `dashboard` in the response SHALL be the document that is stored. A save that is not from a model answer (`POST /api/v1/dashboards`, `PUT /api/v1/dashboards/:id`, revert) SHALL store the layout it is given and the rule SHALL NOT run on it. Stored versions SHALL NOT be rewritten and a read SHALL NOT close rows.

#### Scenario: A generation with a gap

- **WHEN** the model's dashboard has widgets at rows 0 and 3 and nothing in rows 1 and 2
- **THEN** the stored version 1 has the second widget at row 1 and the response `dashboard` equals it

#### Scenario: A chat change with a gap

- **WHEN** a chat turn with outcome `changes` returns a document whose rows 4 and 5 are empty
- **THEN** the new version stores the widgets below them four rows up, with `col`, `w`, `h` and order unchanged

#### Scenario: A point edit closes a gap elsewhere

- **GIVEN** a stored dashboard with an empty row 2 and a widget at row 5
- **WHEN** a model edit of another widget is saved
- **THEN** the new version stores the row 5 widget at row 4

#### Scenario: A document with no empty row

- **WHEN** the model answer leaves no empty row
- **THEN** the stored layouts equal the answer's

#### Scenario: A turn that stores nothing

- **WHEN** a chat turn answers with a question, a text or a removal proposal
- **THEN** no version is stored and no layout is changed

#### Scenario: A manual save is stored as sent

- **WHEN** `PUT /api/v1/dashboards/:id` receives a valid document with an empty row
- **THEN** the version is stored with that layout

#### Scenario: An old dashboard is not rewritten

- **GIVEN** a stored dashboard whose version has an empty row
- **WHEN** it is read
- **THEN** the stored `row` values are returned as stored, and the gap closes in the next version saved from a model answer
