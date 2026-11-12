## 1. Compiler

- [ ] 1.1 `condition()` gets the column's logical type; `between`, `lte` and `gt` with a date-only value on a `timestamp` column compile as in decision 1 (UTC date arithmetic, `9999-12-31` and every other case unchanged); tests of decision 7 in `compile.test.ts`
- [ ] 1.2 Conformance corpus case with a row late on the end day (runs for every adapter); text tests that `describeQuery` and `whatItShows` still say "to <end>"

## 2. Closing

- [ ] 2.1 `CHANGELOG.md`; `pnpm check` and `pnpm build` pass; the integration tests of `packages/data` against the throwaway database pass
