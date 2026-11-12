## 1. Data

- [ ] 1.1 `introspect` option `values`, the bounded read, the personal-data list, tests on the fixture (specs `schema-introspection`, `category-values`)

## 2. Model and backend

- [ ] 2.1 `values` in the prompt data block with its limits; no `samples` on such a column (spec `category-values`)
- [ ] 2.2 The stored setting `categoryValues` (default true), the settings route, what is passed to introspection, `describeEgress`

## 3. Frontend

- [ ] 3.1 Settings: the line under "Where your data goes", the admin switch, the viewer view

## 4. Measurement (a later step, not part of the first PR)

- [ ] 4.1 Eval schemas with `values`, the ten `infra-*` cases without `includeSamples`; before and after on `claude-haiku-5-5`, the gate of `docs/model.md`; the `qwen3:8b` control on both

## 5. Closing

- [ ] 5.1 `docs/data-sources.md`, `docs/model.md`, `docs/security.md`, `docs/threat-model.md`, `docs/api.md`, `docs/ui.md`, `CHANGELOG.md`; `pnpm check`, `pnpm test:integration`, frontend build; Playwright on Settings at 1440, 1280, 375 in light and dark
