## 1. Filter run (a)

- [ ] 1.1 Compiler options `distinct` and `extraRow`; the server compiles a Filter with `ORDER BY <dimension> ASC` and one extra row, trims it and sets `truncated`; remove `valuesTotal` (extra query, type, tests); conformance check; Query tab and docs say why `LIMIT` is one above
- [ ] 1.2 The note "Showing first 50 values, A–Z" under a divider (design system and frontend); stories, tests

## 2. Natural order (b)

- [ ] 2.1 Introspection reads enum labels in `enumsortorder` into `SchemaColumn.enumValues`; `ResultColumn.enumOrder`; integration fixture with an enum
- [ ] 2.2 One value-order function in the frontend; filter lists and a bar chart's "Natural order" use it; tests with an enum fixture and a story

## 3. Docs (d)

- [ ] 3.1 `docs/ui.md`, `docs/design-system.md` (label inside the field, the ring, natural order), `CHANGELOG.md`

## 4. The 50-value rule (c): only after the owner's OK and cost cap

- [ ] 4.1 Introspection `distinct` from `pg_stats`; exact bounded count in the ambiguous band; `SourceSchema.distinct`; validator issue `filter_too_many_values`; prompt text and rule; three new eval cases; one billed before/after run within the cap
