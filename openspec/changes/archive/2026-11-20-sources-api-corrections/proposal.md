## Why

`POST /api/v1/sources/test` answers `capabilities: { "estimate": false }` (code of `mysql-adapter` 3.5 and `designer-review-4` 2.6, in pull request #458), and the Connect form reads it for the cost guard line of the success Notice. The living requirement "Test a connection" lists only `{ ok, tables, truncated? }`. The field is additive; the spec is corrected here.

## What Changes

1. **The test answer carries `capabilities`.** The requirement "Test a connection" now says the `200` answer carries `capabilities: { "estimate": false }` under the same rule as the source view (the guard is on and the adapter of the type cannot estimate; absent otherwise), for every `type`, and nothing else about the plan or the server. A scenario is added. Nothing else of the requirement changes (the whole requirement is carried).

The rule is the one of "The source view says when the cost guard cannot check a source", added by the unarchived `mysql-adapter`; this change points to it and does not restate the guard's details. `mysql-adapter`'s "Test a MySQL or MariaDB connection" says "the same answers", so it follows this text. This change MODIFIES the living requirement, so it archives after `mysql-adapter`.

Spec only; the code is in pull request #458.

## Capabilities

### Modified Capabilities

- `sources-api`: "Test a connection".
