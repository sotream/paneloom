## Why

Without sample values the model does not know which values a text column holds, so it guesses: for "highest memory usage" it filtered `metric` with `"memory"`, `"memory usage"` or `"cpu_usage"` instead of `memory_percent`, and the result was wrong or empty. PR #88 showed the size of it: the ten `infra-*` cases that pin a metric value went from 0/5 to 5/5 and the whole eval from 71.7% to 89.3% once the schema listed the values, with no prompt change. But samples are off by default, and they are a broad switch (five values of any column, personal data included).

The values that matter here are the few distinct values of a category-like column (a status, a kind, a region). They are what the model needs to write a correct filter, and they are far less sensitive than free text. So send those by default, narrowly, and let an admin turn it off.

## What Changes

- **Category values.** Even with `includeSamples` off, introspection reads the distinct values of low-cardinality text columns (at most 20 distinct, each at most 64 characters) with a bounded read-only query and a timeout, and the model prompt carries them as `values` of the column.
- **Exclusions.** Never for a column in Settings `redactColumns`, never for a column the existing default pattern redacts (password, secret, token, key, card ...), and never for a column whose name suggests personal data (a proposed list in `design.md`).
- **Setting.** A new stored setting `categoryValues`, default on, changed by an admin in Settings next to `includeSamples`.
- **Settings "where your data goes".** One more line says whether category values are sent, with the rule in one sentence. The egress description reports it.
- Postgres and CSV sources are both covered (a CSV source is a table in the sandbox database read by the same introspection).
- `includeSamples` keeps its meaning (up to five sample values of any non-redacted column). When it is on, a column that qualifies as a category gets all its distinct values instead of five.

## Capabilities

### New Capabilities

- `category-values`: which columns, the bounded read, the exclusions, the setting, what Settings and the egress description say, what the prompt carries.

### Modified Capabilities

- `schema-introspection` (add-data-layer): the requirement "Sample values" gets a `values` option and a `values` key on a column.

## Impact

- `packages/data` (introspection option, the read), `packages/model` (the `values` block of the prompt data, limits), `packages/backend` (the settings row and route, what it passes to introspection, the egress description), `packages/frontend` (Settings), `packages/evals` (case schemas), `docs/data-sources.md`, `docs/model.md`, `docs/security.md`, `docs/threat-model.md`, `docs/api.md` (the settings route), `docs/ui.md`, `CHANGELOG.md`. One stored setting (default on): possibly one migration of the settings row.
- A change of the data sent to the model (more by default), so the owner decides the default; see the open questions. The measured eval (below) is a separate step.

## Out of scope

- Values of high-cardinality columns, numbers, dates and free text (that stays `includeSamples`).
- Sending result rows (never).
- A per-source or per-column switch (Settings `redactColumns` already hides a column).
- The model prompt wording: the system text does not change; the data block gains a key.
