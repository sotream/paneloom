## ADDED Requirements

### Requirement: Join checks in the conformance suite

`conformanceFixture` SHALL gain a parent table `customers` and a child table `orders` with a foreign key, a second foreign key to a table `addresses` (so two relations join `orders` to `addresses`), a child row whose key is `NULL` and a child row whose key has no parent row (the constraint is created `NOT VALID` or the row is loaded with constraints off, and the fixture says which), and the introspected result of the fixture SHALL list the relations. `runConformance` SHALL run, for an adapter that has `introspect(..., { relations: true })`, after the existing checks and before the estimate checks: `introspect.relations` (the relations of the fixture, `childIndexed` as the fixture's indexes say, none for a hidden or unreadable key), `compile.joins` (the Join SQL scenarios of `query-compiler`: one join, two names for one table, a chain, a composite key, with `sql` accepted by the adapter's own check, and the codes `join_no_relation`, `join_ambiguous`, `join_fan_out`, `join_limit`, `join_alias`, `join_disabled`), `execute.joins` (the rows of a joined query equal the expected rows) and `execute.join-row-count` (`count(*)` and `sum` of a base column are equal with and without a join, including the `NULL` key and the orphan row). An adapter without `relations` support SHALL have the four checks `skipped`, as an adapter without `estimate` has the estimate checks. The count of checks SHALL be whatever it is at that time plus four, and `docs/data-sources.md` SHALL derive it from the suite.

The defects table of "The suite catches broken adapters" SHALL gain: a `compile` that writes `INNER JOIN` (fails `execute.join-row-count`), a `compile` that puts a joined-column condition in `ON` (fails `execute.join-row-count`), a `compile` that does not qualify a column (fails `execute.joins` on the fixture's two columns of the same name), and an `introspect` that lists a relation with a hidden key (fails `introspect.relations`).

#### Scenario: Postgres passes

- **WHEN** `runConformance` runs against the Postgres adapter
- **THEN** the four checks are `passed` and `ok` is `true`

#### Scenario: An inner join is caught

- **GIVEN** a Postgres adapter wrapped so that its `compile` replaces `LEFT JOIN` with `JOIN`
- **WHEN** the suite runs
- **THEN** `execute.join-row-count` is `failed`

#### Scenario: A condition in ON is caught

- **GIVEN** a wrapped adapter that moves a condition on the joined table from `WHERE` into `ON`
- **WHEN** the suite runs
- **THEN** `execute.join-row-count` is `failed`

#### Scenario: An adapter without relations

- **WHEN** the suite runs against an adapter that returns no `relations`
- **THEN** the four checks are `skipped` and `ok` is `true`

#### Scenario: MySQL

- **WHEN** the MySQL adapter's hook of task group 9 lands
- **THEN** the four checks pass on every server of its matrix with none skipped
