## 1. Corrections

- [x] 1.1 `specs/mysql-read-only/spec.md`: "The SQL check for MySQL" and "Layer 5 for MySQL" as corrected (spec only)
- [x] 1.2 Code and tests of group 2 of `mysql-adapter` follow it: `assertSingleSelect(sql, "mysql")` refuses a quoted name before `(` and a second `SELECT` (`packages/data/test/mysql-check-sql.test.ts`, one test each), and the pattern fixtures are `f_x1` and `fx` (`mysql-grants.test.ts`, `mysql-readonly.integration.test.ts`)
