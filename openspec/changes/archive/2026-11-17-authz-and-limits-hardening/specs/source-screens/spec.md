## MODIFIED Requirements

### Requirement: Data overview

`#/sources/<id>` SHALL load `GET /api/v1/sources/<id>` and `GET /api/v1/sources/<id>/schema` and show the heading with the source name, a "Back to sources" link, and for each table a section with the heading "<table> (<kind>)" and a `<table>` with the columns "Column", "Type", "Nullable" and one row per column (type as `number`, `text`, `boolean`, `date`, `timestamp`, `other`; nullable "yes" or "no"; a redacted column shows "hidden"). A switch "Show sample values" (default off) SHALL be shown to an `editor` and an `admin` and SHALL NOT be shown to a `viewer` (the server refuses samples to a viewer); it SHALL request the schema again with `samples=3` and add a column "Samples" with up to 3 values (long text cut at 40 characters with an ellipsis); with the box off the request carries no `samples` parameter. The text "Shown to editors and administrators, and only while "Send sample values" is on in Settings; hidden columns never show values." SHALL be next to the switch. If `truncated` is true the note "The list is cut: the source has more tables than are shown." SHALL show. A `404 source_not_found` shows the heading "Source not found" with a link back; a `502` shows `role="alert"` "The data source could not be reached." with "Try again".

#### Scenario: Tables

- **GIVEN** the schema answer is `SCHEMA`
- **WHEN** `go("#/sources/s1")`
- **THEN** the heading "CRM", the section "leads (table)" and the rows `id number no`, `stage text yes` are shown, and the schema call had no `samples` parameter

#### Scenario: Samples

- **WHEN** the user ticks "Show sample values"
- **THEN** a call with `samples=3` is made and the column "Samples" appears with the values of the answer

#### Scenario: A viewer

- **GIVEN** a `viewer` session
- **WHEN** `go("#/sources/s1")`
- **THEN** the tables show and there is no "Show sample values" switch

#### Scenario: Unreachable

- **GIVEN** the schema answers `502`
- **THEN** the alert "The data source could not be reached." and "Try again" are shown
