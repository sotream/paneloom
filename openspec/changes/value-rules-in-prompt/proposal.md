## Why

Parts 1 to 3 of the dirty-data plan (December 2026) let a person merge spellings into a rule, and the compiler applies it as a `CASE`. The model does not know the rules. Two things follow, both measured in the work of `value-merge-rules`:

1. A request such as “only open tickets” can make the model filter by one raw spelling (`open`), and the compiled `CASE` then returns `Open`, so the filter matches nothing. The model has to use the merged name.
2. The model writes assumptions such as “City names are used as stored” after the person merged them. The designer asked to hide that line while a rule exists ([#1018](https://github.com/sotream/paneloom/issues/1018), answer 2). `value-merge-rules` (design, answer 2 to the Engineer) could not do it: a stored assumption is a bare sentence with no column, and matching words would hide too much or too little. The fix named there (“the model writing the column of an assumption”) is this change.

This is part 5 of the plan. It is a prompt text change, so it needs the owner's approval, a budget and a full eval run before merge (`tasks.md`, group 5). Source: `value-merge-rules` archived design (answer 2) and task 4.1, and the issues above.

## What Changes

- **The prompt tells the model about the rules** (`model-prompt`, ADDED; `prompt-builder`, ADDED): a text column with an active rule carries `"merged"`: the names of its rules, only for a column that already carries category `values` in the prompt, else `true` with no name (so a `city` column or any personal-looking column leaks nothing). Two new lines in all eight system tables: use the merged name in a filter, a title, a label and a sentence; write no assumption about the spellings of that column at all (not even that they are merged or counted as one); one `spellings` entry, naming the column, for every assumption about spellings. Prompt ids `generate` 155 to 162 and chat 157 to 164 after the measurements (first placement 131 to 138 and 133 to 140). No existing wording is cut; the size bounds move instead.
- **The assumption column** (`widget-assumptions`, ADDED): a widget may carry `spellings`: `[{ assumption: index, column }]`, written by the model only for an assumption about how spellings are counted. No other key and no pin.
- **Choices** (`widget-inspector`, MODIFIED “The Query tab lists Choices”): an assumption with a `spellings` entry whose column has an active rule is hidden while the rule exists and returns when it is removed. Assumptions stored before this change stay, below the rule row, as the designer's fallback said.
- **Egress** (`value-variants`, MODIFIED “Variants never reach the model”): the last sentence said a rule goes to no model; now only its name, under the limits above, never its spellings. `value-merge-chat` (MODIFIED “The model never sees a finding”) scopes its “no prompt text changes” sentence.
- **Eval** (`eval-harness`, ADDED): cases with `valueRules`, three checks (`value_filter_uses_name`, `no_spelling_assumption`, `spelling_assumption_has_column`) and eight cases.

## Non-goals

- Part 4 (AI synonyms) is `value-synonyms-ai`; the two ship independently, in either order.
- Rules written as a free-form language, a rule list in Copy for AI, any change to how the compiler applies rules, any new screen.
- Sending rule spellings, or the names of a `city` or other personal-looking column, to the model. That would extend the owner's decision of 2026-11-16 and is not in this change (design, owner decision 2).

## Impact

`packages/model` (prompt text and tables, `SchemaColumnInput`, `PromptId`, the validators), `packages/catalog` (the widget schema `spellings`), `packages/backend` (the rules put on the prompt's schema in `generate`, `edit` and `chat`), `packages/frontend` (Choices hides an assumption), `packages/evals` (cases, checks), `docs/model.md`, `docs/catalog.md`. No migration, no setting, no screen.
