## Why

Three slips in the merged `mysql-adapter` text, found while implementing group 2. A merged change cannot be edited, so they are corrected here (spec only; the code of group 2 already does what this says).

1. **The pattern fixture of "Layer 5".** The scenario "Accounts against real servers" lists `INSERT` on a pattern database `` `f\_x%`.* `` "that matches `fx`". By the rule the same requirement states (`\_` is a literal underscore), `f\_x%` matches `f_x` followed by anything, so it matches `f_x1` and does not match `fx`. The fixture is `f_x1` (matched) and `fx` (not matched).
2. **A stored function called by a quoted name passes the token list.** The list accepts "backtick-quoted identifiers" and "after a `.` only a backtick-quoted identifier", and refuses `` `db`.count(...) `` because a word after a dot is refused. But `` `db`.`f`(1) `` is the same call written with quotes, and every token of it is on the list. The design says a qualified call is "a stored function of that database and is refused". The corpus test of group 2 found it. The compiler never writes a quoted name followed by `(`.
3. **A subquery passes the token list.** The scenario "One test per class" expects ``SELECT (SELECT 1) FROM `t` `` to be refused, but `SELECT`, `(` and `)` are each on the list and "the first token must be `SELECT`" does not forbid a second one. `SELECT` is accepted only as the first token.

## What Changes

- `mysql-read-only`, "The SQL check for MySQL": a quoted identifier is never followed by `(`; `SELECT` only as the first token; the scenario "One test per class" gets the stored-function and the `IN (SELECT ...)` strings.
- `mysql-read-only`, "Layer 5 for MySQL": the pattern fixtures (`f_x1` matched, `fx` not), as a scenario of its own.
- The Postgres grammar is untouched. It has the same second-`SELECT` property (`SELECT (SELECT 1)` is accepted by `assertSingleSelect(sql)`); that is not changed here and is reported to the lead.

## Capabilities

### Modified Capabilities

- `mysql-read-only` (added by `mysql-adapter`, not yet archived): the two requirements above.
