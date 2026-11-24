## ADDED Requirements

### Requirement: Messages that point the repair the right way

The `message` of two issues SHALL say what to do, because the repair prompt passes it to the model:

- an `invalid_value` on a dimension's `bucket` whose value is `null` SHALL read "Leave bucket out for a dimension that is not grouped by time; a time bucket is one of: hour, day, week, month, quarter, year." (the list is the allowed buckets); any other invalid bucket keeps "Must be one of: ...". The issue's `code`, `path`, `allowed` and `received` are unchanged. (A billed Haiku run answered "Must be one of" by giving a text column a time bucket.)
- a `duplicate_value` on a DataTable column's `field` SHALL read "\"<alias>\" is listed twice; each column shows a different alias, so remove one of them." The code and path are unchanged. (A billed Haiku run answered an `unknown_alias` on a delta column by pointing it at an alias that another column already showed.)

The model layer already reads `"bucket": null` as absent (`model-prompt`), so the first message is for an answer that reaches the validator by another way (a saved or an imported dashboard).

#### Scenario: A null bucket

- **WHEN** a dashboard has `"bucket": null` on the dimension of its BarChart, and then `"bucket": "fortnight"`
- **THEN** the first issue is `invalid_value` with `received` `null` and the message above, and the second has the message "Must be one of: hour, day, week, month, quarter, year."

#### Scenario: A repeated column

- **WHEN** a DataTable lists the alias `name` twice
- **THEN** the issue is `duplicate_value` at the second column with the message above
