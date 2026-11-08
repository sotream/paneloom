## Decisions

- **Prompt, not validator.** A query without the filter is valid and runs; only the request says which quantity is meant. The rule goes where the model reads the request.
- **Wording without dataset names.** The rule says "a column that names the kind of quantity of another column"; it does not mention `metric` or `infra`, so it cannot be a fit to the eval set. The examples in the text use neutral words (`kind`, `amount`).
- **Where the values come from.** The model may only filter on a value it can see. If the schema block lists no values for that column, the rule tells it to use the value that matches the words of the request (for example `memory_percent` for "memory"), which the eval dataset does show. Whether sample values are sent is the existing egress setting and does not change.
- **Version.** The system text changes, so the four prompt versions move to 3. The rule in `docs/model.md` applies: measured before and after, no drop.

## Open questions

- For the owner: run the measured eval when a key can be used. The "before" is `/tmp/eval-after4` (36 of 65).
