The change is approved by the owner and the designer in December 2026 as part 1 of five (proposal, Non-goals). Each part below is one commit on its own branch, squash merged.

Rules for every part:
- No AI attribution in a commit or a pull request.
- No real credential; test values only. Never read `.env` files.
- No billed model run, and none is needed. Everything runs on a throwaway local PostgreSQL and MySQL bound to 127.0.0.1.
- Prefix runs with `export PATH="$HOME/.nvm/versions/node/v26.13.1/bin:$PATH"`.
- Stop every service you started, and check `ps` for an orphan `cli.js serve` under your worktree before you report.

## 1. Implementation

- [x] 1.1 `packages/data`: `variantKey(value)` (design 2) and `groupVariants(rows)` (design 4: groups, order, caps, `more`, `partial`) as pure functions with unit tests (Kyiv, NBSP, double space, NFKC `ﬁ`, empty key, tie by bytes, 51 groups, 21 values).
- [x] 1.2 `introspect-shared.ts`: the constants of design 3, `IntrospectOptions.variants?: boolean` (default `false`, another type is `invalid_config`), `SchemaColumn.variants`. The PostgreSQL and MySQL introspection read per column as design 3 says (MySQL by `CAST(... AS BINARY)`), skip hidden, unique, non-text, view columns, respect the budgets and tolerate a failed read. CSV uses the PostgreSQL path.
- [x] 1.3 `packages/backend/src/api/signals-cache.ts`: the variants part of an entry (store, take, drop with the source, clear with the settings), never applied to a prompt schema.
- [x] 1.4 `packages/backend/src/api/sources.ts`: `?variants=1` on the schema route, `403` for a viewer, `400` for another value, cache read and store as design 6 says.
- [x] 1.5 Check that `SchemaInput`, the prompt builder, `toSourceSchema` and the three prompt-building callers do not read `variants`. No prompt text changes.
- [x] 1.6 Fixture `orders_dirty_cities.csv` for the tests (13 groups before, 4 cities after) and the helpdesk seed unchanged. `docs/` line for the schema route and a `CHANGELOG.md` entry.
- [x] 1.7 `pnpm -r typecheck`, `pnpm lint`, unit tests, `pnpm storybook` build (nothing changes in it; it must still pass).

## 2. Tester (black-box, from the specs only)

- [ ] 2.1 From `specs/` of this change only, without reading the implementation diff: a test for each scenario of `value-variants` and of the two MODIFIED requirements of `quality-signals`, on PostgreSQL, MySQL and CSV. The prompt scenario compares the full prompt text of a source with variants and one without. A found bug is an `it.fails("BUG: ...")` test.
- [ ] 2.2 Run the black-box suite, including the browser suites with `A11Y_BROWSER` (they skip silently without it), on throwaway servers; free runs only.

## 3. After merge

- [ ] 3.1 Remove the worktree and the branch once the pull request is merged.
