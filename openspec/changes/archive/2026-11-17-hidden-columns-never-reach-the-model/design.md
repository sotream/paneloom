## Context

Hidden means: listed in Settings `redactColumns` (`column`, `table.column`) or matching the default pattern (`SENSITIVE`). Three places decided it differently: the adapter flagged `redacted` only while sampling or reading category values; the prompt skipped values and samples but printed name and type; the validator view ignored the flag; the run, copy and save paths introspected without the Settings list at all.

## Decisions

1. **One flag, set once, in `introspect`.** After the columns are read, every hidden column gets `redacted: true` and loses `enumValues`, whatever `samples` and `values` say (also a column of type `other`). The sampling and category passes keep their own skip, which now reads the same flag. The Settings overview (`GET /sources/:id/schema`) already asked for samples and so already showed "hidden"; it is unchanged and still lists hidden columns as hidden for admins.
2. **Remove, do not mark.** The prompt block and both validator views drop the column; they do not annotate it. A model cannot name a column it never saw, and the validator then gives `unknown_column` with the existing repair path, so nothing new is needed in the prompt text (`allowed` in an issue lists only the visible columns).
3. **Compiler as the second layer, by flag.** `compile` gets the schema; with the flag it refuses a field on a hidden column with `column_hidden` and the path of the field. The run and Copy routes are the only callers with a stored (older) query, so they now pass the Settings list to `introspect`. Alternative: a check in the run route only; rejected because `compile` is the single place every field of every query passes (`orderBy` and a table's columns name aliases of those fields), and the route would have to repeat the walk. A refusal in the run route keeps the existing `422 query_rejected "(<code>)"` shape; no new API error code, so `docs/api.md` needs only the listed message.
4. **No default pattern in the compiler.** The compiler does not know Settings; it goes by the flag, which the routes now always set. A caller that passes an unflagged schema opts out (the conformance suites and the unit tests do).
5. **Save routes.** `checkDocument` introspected with no Settings. It now passes them, so a hand save follows the same rule as the model; this closes the same hole for a client that posts the widget itself.
6. **No prompt text change.** `buildPrompt` filters the columns before the cap and the budget. The prompt constants are untouched, so the prompt ids and versions stay and no billed eval is needed.

## Risks

- A table whose columns are all hidden stays with no columns (the model may then say there is nothing to show); the table name is not secret by this rule.
- An existing dashboard over a column that gets hidden stops saving and running. That is what hiding is for; the message says the column is hidden, and showing the column restores both.
