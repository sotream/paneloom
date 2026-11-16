## MODIFIED Requirements

### Requirement: Sample values

`options` SHALL accept `{ samples?: number, values?: boolean, redactColumns?: string[], redactDefaults?: boolean }` and nothing else; anything else (an unknown key, `samples` that is not an integer from 0 to 10, `values` that is not a boolean) SHALL reject with a `DataError` of code `invalid_config`. With `samples` absent or `0` and `values` absent or `false` no `samples` or `values` key appears anywhere in the result. With `samples: n`, each column of type `number`, `text`, `boolean`, `date` or `timestamp` gets `samples`: at most `n` distinct non-null values taken from the first 1000 non-null rows of the column (in no promised order), mapped like query results, with strings cut to 100 characters; a column with no non-null values gets no `samples` key. Columns of type `other` never get samples. With `values: true`, each `text` column that qualifies as a category (at most 20 distinct non-null values among the first 10 000 non-null rows, none longer than 64 characters, not redacted, name not on the personal-data list) gets `values`, all its distinct values, and no `samples`. A column is redacted, gets `redacted: true` and neither `samples` nor `values`, if its `"table.column"` or `"*.column"` appears in `redactColumns`, or, unless `redactDefaults` is `false`, if its name matches the case-insensitive pattern `pass(word)?|passwd|secret|token|api[_-]?key|ssn|card|cvv|iban|private[_-]?key`. Sampling and the category read SHALL use the same read-only transaction and a timeout of 10 seconds per column for samples and 5 seconds per column for values, and values SHALL only ever be read, never logged.

#### Scenario: Off by default

- **WHEN** `introspect(conn)` and `introspect(conn, { samples: 0 })` are called
- **THEN** no column in either result has a `samples` or a `values` key

#### Scenario: Samples

- **WHEN** `introspect(conn, { samples: 3 })` is called on the fixture
- **THEN** `events.kind` has `samples` of length 3 whose members are distinct and a subset of `["signup", "purchase", "refund"]`; `events.ok` has `samples` of length 2; `events.amount` has 3 distinct numbers; `events.note` has at most 3 strings and no `null`

#### Scenario: Category values

- **WHEN** `introspect(conn, { values: true })` is called on the fixture
- **THEN** `events.kind` has `values` equal to the three kinds and no `samples`; `events.amount` and `events.id` have neither; `accounts.email` has no `values`

#### Scenario: Unknown option

- **WHEN** `introspect(conn, { values: "yes" })` is called
- **THEN** it rejects with `invalid_config`
