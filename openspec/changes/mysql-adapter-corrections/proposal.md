## Why

Five slips in the merged `mysql-adapter` text, found while implementing group 2. A merged change cannot be edited, so they are corrected here (spec only; the code of group 2 already does what this says).

1. **The pattern fixture of "Layer 5".** The scenario "Accounts against real servers" lists `INSERT` on a pattern database `` `f\_x%`.* `` "that matches `fx`". By the rule the same requirement states (`\_` is a literal underscore), `f\_x%` matches `f_x` followed by anything, so it matches `f_x1` and does not match `fx`. The fixture is `f_x1` (matched) and `fx` (not matched).
2. **A stored function called by a quoted name passes the token list.** The list accepts "backtick-quoted identifiers" and "after a `.` only a backtick-quoted identifier", and refuses `` `db`.count(...) `` because a word after a dot is refused. But `` `db`.`f`(1) `` is the same call written with quotes, and every token of it is on the list. The design says a qualified call is "a stored function of that database and is refused". The corpus test of group 2 found it. The compiler never writes a quoted name followed by `(`.
3. **A subquery passes the token list.** The scenario "One test per class" expects ``SELECT (SELECT 1) FROM `t` `` to be refused, but `SELECT`, `(` and `)` are each on the list and "the first token must be `SELECT`" does not forbid a second one. `SELECT` is accepted only as the first token.

4. **`tinyint(1) unsigned` on MySQL 8.4.** The scenario "The width of tinyint(1)" expects `boolean` for `tinyint(1) unsigned` on every server, but MySQL 8.4 drops the display width of an unsigned tinyint from `COLUMN_TYPE` (`tinyint unsigned`). Decided by the lead: on MySQL it is `number` (the server no longer says), on MariaDB (which keeps `tinyint(1) unsigned`) `boolean`; signed `tinyint(1)` and `BOOLEAN` stay `boolean` on both.
5. **MariaDB `BINLOG MONITOR`** (the MariaDB name of `REPLICATION CLIENT`) is not in the harmless list. Said explicitly: it stays in the third class and refuses the account (fail closed).

## What Changes

- `mysql-read-only`, "The SQL check for MySQL": a quoted identifier is never followed by `(`; `SELECT` only as the first token; the scenario "One test per class" gets the stored-function and the `IN (SELECT ...)` strings.
- `mysql-read-only`, "Layer 5 for MySQL": the pattern fixtures (`f_x1` matched, `fx` not), as a scenario of its own.
- `mysql-introspection`, "Type mapping": the width of `tinyint(1) unsigned`, by server. `mysql-read-only`, "Layer 5 for MySQL": the MariaDB monitoring privileges are named as refused, with a scenario.
- The Postgres grammar is untouched. It has the same second-`SELECT` property (`SELECT (SELECT 1)` is accepted by `assertSingleSelect(sql)`); that is not changed here and is reported to the lead.

## Capabilities

### Modified Capabilities

- `mysql-read-only` and `mysql-introspection` (added by `mysql-adapter`, not yet archived): the requirements above.
