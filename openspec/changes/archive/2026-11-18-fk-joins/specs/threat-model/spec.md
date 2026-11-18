## ADDED Requirements

### Requirement: Joins are in the threat model

`docs/threat-model.md` SHALL add rows to its table of threats, each with a control and an evidence path that exists, and SHALL name the new data in its assets: the relation graph of a source (the table names, the constraint names and the key columns it reveals) is part of the source's schema, not secret from the people who can read the schema, and is never returned by an API. The rows SHALL be:

1. **SQL injection through a join identifier**: a table, column, schema or join name, an `as`, a `via`, or a constraint name carries SQL. Control: every identifier is an introspected name or an alias-pattern `as`, quoted by the dialect with the quote doubled; `via` and constraint names are matched, never written in SQL; the SQL check allows one join form; the hostile cases of the corpus. Evidence: `packages/data/test/compile-joins.test.ts`, `packages/data/test/spec-corpus.ts`, `packages/data/test/check-sql-joins.test.ts`.
2. **A hidden column leaks through a join**: through a joined column, a hidden key, a dashboard filter, an extra aggregate, Copy for AI, an export, an error message or the prompt. Control: the hidden flag is decided by the real table of each reference; a relation with a hidden key does not exist; the extras and the filters key by table; no message names a hidden column or an unusable relation. Evidence: `packages/data/test/join-hidden.test.ts`, `packages/backend/test/joins-hidden.integration.test.ts`, `packages/model/test/join-prompt.test.ts`.
3. **Cost amplification through joins**: a wide join, a many-to-many fan-out, a join without an index. Control: at most 4 joins and a depth of 3, `QUERY_MAX_JOINS`, only many-to-one joins along a unique key (a join never multiplies rows, no join without a key condition exists), the query cost guard on the joined statement and its extras, the timeout and the row cap. Evidence: `packages/data/test/resolve-joins.test.ts`, `packages/data/test/join-row-count.integration.test.ts`, `packages/backend/test/joins-cost-guard.integration.test.ts`.
4. **Disclosure of the foreign-key graph to someone who cannot see a table**: a constraint that points at a table or column the source's role cannot read, or one whose key is hidden. Control: a relation is read only when both tables and every key column are visible to the role and none is hidden; the schema route returns no relation; an error never says that a relation exists but cannot be used. Evidence: `packages/data/test/relations.integration.test.ts`, `packages/backend/test/joins-schema-route.integration.test.ts`.
5. **Suggested SQL is run, or is a pasted trap**: the text of `CREATE INDEX` or `CREATE VIEW` is executed by the service, or an identifier with a control character or a quote turns the pasted text into something else. Control: the suggestion builders import no connection and nothing sends their text anywhere; `assertSingleSelect` and the read-only layers refuse it; identifiers outside a conservative character set make no suggestion; the text is shown as text. Evidence: `packages/data/test/suggest.test.ts`, `packages/frontend/test/query-tab-hints.test.tsx`.

The "Not covered" section SHALL say that a relation name is part of the prompt only where two relations join the same pair of tables and that the existing "text in the data" row covers an injection through it (the name rule limits it to letters, digits, `_`, `$` and `-`).

#### Scenario: Rows

- **WHEN** the table of `docs/threat-model.md` is parsed
- **THEN** it has a row for each threat above, and no cell of "Control" or "Evidence" is empty

#### Scenario: Evidence exists

- **WHEN** every repository path named in an "Evidence" cell is resolved
- **THEN** each exists (`packages/backend/test/docs.test.ts` fails otherwise), and the new rows name the files above

#### Scenario: The prompt injection note

- **WHEN** the "Not covered" section is read
- **THEN** it has the sentence about relation names
