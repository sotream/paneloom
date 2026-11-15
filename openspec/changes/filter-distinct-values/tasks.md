## 1. Data layer

- [ ] 1.1 `compileQuery` and the adapter `compile` signature take `{ distinct }`; compile and conformance tests (SQL text, null row, order by alias, ignored with a measure, `check-sql` accepts it, a DataTable-shaped query unchanged, seed: 200 leads give all stages)

## 2. Callers

- [ ] 2.1 `dashboards.ts` run and copy, evals runner pass `distinct` for a Filter; backend test: a Filter whose first rows repeat still lists every value

## 3. Docs

- [ ] 3.1 `CHANGELOG.md`, the data-layer doc line on the compiler
