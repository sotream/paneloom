## Decisions

- **Order in the app, not in the prompt.** The model is free to write `ORDER BY month DESC LIMIT 2` and that is a natural query. The card must not depend on it, so the app sorts. Only a dimension with a `bucket` counts as time; ISO dates and bucket labels sort the same as text. A KPI without a time dimension is left as returned.
- **`polarity` is optional and additive.** An existing stored dashboard is still valid, so `DASHBOARD_VERSION` stays 1 and no migration is added. The generated JSON schema and the catalog fixture change.
- **No guessing.** The frontend does not infer polarity from names such as `mrr` or `revenue`: that is a guess about a dataset. Until the model sets the prop, the change is neutral.
- **Prompt.** Adding a prop to the catalog changes what the prompt can offer. A change to the prompt text follows the rule in `docs/model.md`: a measured before and after (at least 5 repeats), no drop in any case, a new prompt version. That needs the owner's key, so it is a separate step after this change. This change does not touch the prompt.
- **Navigation.** `.topbar nav a` gets the default text colour; `[aria-current="page"]` stays as it is. The generic `a` rule (accent text, for running text and links such as "View data") stays.

## Open questions

- For the designer: none. The first two points are her findings; the rest only applies her rules.
- For the owner: run the measured eval for the prompt change when a key can be used.
