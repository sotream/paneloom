## Why

Parts 1 to 3 of the dirty-data plan (December 2026) are shipped: code finds spellings that differ in case, spaces and Unicode form, and a person merges them in the chat, or writes “treat Kiev and Київ as Kyiv” by hand. `Kiev`, `Kyiv` and `Київ` are still found only by a person who knows them. This change is part 4: a model proposes that different strings mean the same value (synonyms and translations), and a person confirms each proposal through the same finding card and the same pick as part 2. A rule is still made only by a person's pick.

It is the one case where city values go to a model, which the owner allowed on 2026-11-16 as the only exception to the personal-data list (`design.md`, “The owner's decision”). Sources: the plan in [#1017](https://github.com/sotream/paneloom/issues/1017) and [#1018](https://github.com/sotream/paneloom/issues/1018) (parts 1 to 3, closed), the archived `value-variants` and `value-merge-rules`.

## What Changes

- **A separate small request** (`value-synonyms`, new): only for a text column named `city`, only with `categoryValues` on, only when the column has at most 20 distinct keys of at most 64 characters, never for a hidden column. One model call of its own (prompt `synonyms@1`, 512 output tokens, 8 seconds, no repair), values only, no table or column name, answer parsed strictly and checked against what was sent. Cached in memory for 60 minutes; a failure means no finding.
- **A suggestion is a finding** (`value-merge-chat`, ADDED and one MODIFIED sentence): the same card, buttons and pick as part 2, one group at a time, no `Merge all`, a note line “Suggested by AI. These may be the same place.”, and a rule that is an ordinary rule with “(suggested by AI)” in Activity.
- **Settings** (`category-values`, MODIFIED “What Settings says”): the sentence “Never from … columns that look personal” gets its exception and a line “City names: sent / not sent”, no new switch.
- **Eval** (`eval-harness`, ADDED): a synonym suite of 14 cases (plus 4 scripted-only), `paneloom-eval synonyms`, with its own report outside the dashboard gate. A billed run needs the owner's OK (`tasks.md`).
- **`docs/spec.md`** line “Nothing else from the database is sent” needs the exception; `docs/threat-model.md`, `docs/model.md` and the Settings text follow (tasks 1.7).

## Non-goals

- Any change to the generate, edit or chat prompts: city values still never reach them (byte-identical, tested). Part 5 (the model knows the rules) is the separate change `value-rules-in-prompt`; the two ship independently.
- Any other column, any content test for “is this a city”, a second switch, a stored model answer, typo correction (a typing mistake is not a synonym).
- A bulk accept of suggestions.

## Impact

`packages/data` (the city read), `packages/model` (`suggestSynonyms`, the prompt, `PromptId`), `packages/backend` (the turn's end in `findings.ts` and `chat.ts`, the cache, the egress line of the settings route), `packages/frontend` (the Settings lines, the note line of the card), `packages/evals` (cases, command, checks), `docs/`. No migration, no new table, no new setting.
